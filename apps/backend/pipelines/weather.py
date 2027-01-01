"""Local weather pipeline. Run from apps/backend with the optional pipeline dependencies."""

import argparse
import json
import math
import os
import random
import time
from collections import Counter
from datetime import UTC, date, datetime, timedelta
from hashlib import sha256
from pathlib import Path
from tempfile import TemporaryDirectory
from uuid import uuid4
from zoneinfo import ZoneInfo

import duckdb
import httpx

from plantiq.weather import PILOTS, POINTS, POWER, REFERENCE, advance_seen, first_seen, read_json

WIB = ZoneInfo("Asia/Jakarta")
DAY = timedelta(days=1)
LAND_FIELDS = (
    "elevation_m",
    "slope_pct",
    "cover",
    "soil_type",
    "soil_ph",
    "drainage",
    "road_distance_m",
    "water_distance_m",
)


def encode(value):
    return json.dumps(value, sort_keys=True, separators=(",", ":"), allow_nan=False).encode()


def put(path, value):
    path.parent.mkdir(parents=True, exist_ok=True)
    tmp = path.with_name(uuid4().hex + ".tmp")
    tmp.write_bytes(encode(value))
    tmp.replace(path)


def dates(start, end):
    for offset in range((end - start).days + 1):
        yield start + offset * DAY


def unique(pairs):
    obj = {}
    for key, value in pairs:
        if key in obj:
            raise ValueError("duplicate")
        obj[key] = value
    return obj


def fetch(code, start, end):
    if code not in POINTS:
        return encode(
            {"seed": "plantiq-v1", "province": code, "start": str(start), "end": str(end)}
        )
    lon, lat = POINTS[code]
    params = dict(
        parameters="T2M,PRECTOTCORR",
        community="AG",
        longitude=lon,
        latitude=lat,
        start=start.strftime("%Y%m%d"),
        end=end.strftime("%Y%m%d"),
        format="JSON",
    )
    params["time-standard"] = "UTC"
    with httpx.stream("GET", POWER, params=params, timeout=30) as response:
        response.raise_for_status()
        raw = bytearray()
        for part in response.iter_bytes():
            raw.extend(part)
            if len(raw) > 1_000_000:
                raise ValueError("size")
        return bytes(raw)


def normalize(code, raw, start, end, rights):
    if not rights:
        raise ValueError("rights")
    doc = json.loads(raw, object_pairs_hook=unique)
    quarantine = []
    rows = []
    if code not in POINTS:
        for d in dates(start, end):
            rng = random.Random(f"{doc['seed']}-{code}-{d}")
            rows.append(
                dict(
                    date=str(d),
                    rain=round(rng.uniform(0, 25), 2),
                    temp=round(rng.uniform(22, 32), 2),
                )
            )
        return rows, quarantine, doc["seed"], ["synthetic"]
    header = doc["header"]
    meta = doc["parameters"]
    values = doc["properties"]["parameter"]
    if (
        header["time_standard"] != "UTC"
        or header["start"] != start.strftime("%Y%m%d")
        or header["end"] != end.strftime("%Y%m%d")
        or tuple(doc["geometry"]["coordinates"][:2]) != POINTS[code]
    ):
        raise ValueError("scope")
    if meta["T2M"]["units"] != "C" or meta["PRECTOTCORR"]["units"] != "mm/day":
        raise ValueError("units")
    valid = {d.strftime("%Y%m%d") for d in dates(start, end)}
    for field in ("T2M", "PRECTOTCORR"):
        if not isinstance(values[field], dict) or set(values[field]) - valid:
            raise ValueError("schema")
    fill = header["fill_value"]
    if not isinstance(fill, (float, int)) or fill >= 0:
        raise ValueError("schema")
    for d in dates(start, end):
        row = {"date": str(d)}
        for var, col in (("T2M", "temp"), ("PRECTOTCORR", "rain")):
            x = values[var].get(d.strftime("%Y%m%d"))
            if x is None or x == fill:
                row[col] = None
            elif type(x) not in (float, int) or not math.isfinite(x) or (col == "rain" and x < 0):
                quarantine.append({"date": str(d), "column": col, "reason": "invalidValue"})
                row[col] = None
            else:
                row[col] = x
        rows.append(row)
    if not all(any(row[k] is not None for row in rows) for k in ("temp", "rain")):
        raise ValueError("empty")
    return rows, quarantine, header["api"]["version"], header["sources"]


def publish(folder, snapshot):
    # Use a fresh file for each revision. Publish the API read model last.
    gold = folder / "gold"
    gold.mkdir(exist_ok=True)
    with TemporaryDirectory(dir=gold) as scratch:
        dest = Path(scratch) / "daily.parquet"
        rows = snapshot["days"]
        with duckdb.connect(config={"threads": 1}) as db:
            db.execute("create table daily (day date primary key,rain double,temp double)")
            db.executemany(
                "insert into daily values (?,?,?)",
                [(r["date"], r["rain"], r["temp"]) for r in rows],
            )
            db.table("daily").order("day").write_parquet(str(dest))
            if db.read_parquet(str(dest)).count("*").fetchone()[0] != len(rows):
                raise ValueError("reconcile")
        path = gold / (snapshot["version"] + ".parquet")
        if not path.exists():
            dest.replace(path)
    put(gold / (snapshot["run"] + ".json"), {k: v for k, v in snapshot.items() if k != "days"})
    put(folder / "current.json", snapshot)


def utc_now():
    return datetime.now(UTC)


def ingest(root, code, through, slot="manual", full=False, *, scheduled_for=None, retry=None):
    if code not in PILOTS or slot not in ("manual", "morning", "evening"):
        raise ValueError("scope")
    folder = root / code
    run = uuid4().hex
    now = utc_now()
    status = dict(id=run, at=now.isoformat(), stage="fetch", attempts=[], durations={}, ok=False)
    if scheduled_for:
        status.update(scheduledFor=scheduled_for.isoformat(), through=str(through))
    if retry:
        status.update(retryOf=retry["id"], attempts=list(retry["attempts"]))
    clock = time.monotonic()

    def stage(name):
        nonlocal clock
        status["durations"][status["stage"]] = round((time.monotonic() - clock) * 1000)
        clock = time.monotonic()
        status["stage"] = name

    try:
        first = (through + DAY).replace(day=1)
        start = first.replace(year=first.year - 1)
        old = read_json(folder / "current.json")
        if old and old["through"] > str(through):
            raise ValueError("regression")
        begin = start
        prior = []
        if old and not full and old["start"] <= str(start) and old["through"] <= str(through):
            # Revisit the last seven days and any older date with missing variables.
            cutoff = date.fromisoformat(old["through"]) - 6 * DAY
            for row in old["days"]:
                if row["date"] < str(start):
                    continue
                if row["date"] >= str(cutoff) or None in row.values():
                    break
                prior.append(row)
            begin = start + len(prior) * DAY
        limit = 1 if retry else 3
        for attempt in range(limit):
            try:
                raw = fetch(code, begin, through)
                status["attempts"].append("success")
                break
            except httpx.HTTPError as exc:
                status["attempts"].append("network")
                permanent = (
                    isinstance(exc, httpx.HTTPStatusError)
                    and 400 <= exc.response.status_code < 500
                    and exc.response.status_code != 429
                )
                if permanent:
                    raise
                if attempt + 1 == limit:
                    if slot == "morning" and scheduled_for and not retry:
                        status["retryDue"] = (utc_now() + timedelta(hours=1)).isoformat()
                    raise
                time.sleep(2**attempt)
        acquired = utc_now().isoformat()
        digest = sha256(raw).hexdigest()
        bronze = folder / "bronze" / (digest + ".json")
        bronze.parent.mkdir(parents=True, exist_ok=True)
        if not bronze.exists():
            bronze.write_bytes(raw)
        stage("validate")
        rights = REFERENCE if code in POINTS else "plantiq-synthetic-v1"
        rows, issues, revision, sources = normalize(code, raw, begin, through, rights)
        status.update(
            accepted=sum(v is not None for row in rows for v in (row["rain"], row["temp"])),
            rejected=len(issues),
            reasons=dict(Counter(x["reason"] for x in issues)),
        )
        status["missing"] = 2 * len(rows) - status["accepted"] - len(issues)
        days = prior + rows
        if prior:
            sources = sorted(set(old["sources"]) | set(sources))
        if len(days) != (through - start).days + 1:
            raise ValueError("reconcile")
        previous = {r["date"]: r for r in old.get("days", [])}
        if any(
            previous.get(row["date"], {}).get(k) is not None and row[k] is None
            for row in rows
            for k in ("rain", "temp")
        ):
            raise ValueError("regression")
        put(folder / "silver" / (run + ".json"), dict(days=rows, quarantine=issues, raw=digest))
        origin = "reanalysis" if code in POINTS else "synthetic"
        latest = next((row for row in reversed(days) if None not in row.values()), None)
        if latest is None:
            raise ValueError("empty")
        version = sha256(encode([code, origin, revision, days])).hexdigest()
        seen = advance_seen(previous, first_seen(folder, old), days, acquired)
        snapshot = dict(
            run=run,
            version=version,
            province=code,
            days=days,
            latest=latest,
            start=str(start),
            through=str(through),
            fetched=acquired,
            origin=origin,
            source=POWER if code in POINTS else "plantiq-synthetic-v1",
            revision=revision,
            sources=sources,
            rights=rights,
            point=POINTS.get(code),
            availability="first_seen_at_fetch",
            firstSeen=seen,
            availabilityVersion=sha256(encode(seen)).hexdigest(),
            land=dict.fromkeys(LAND_FIELDS),
            raw=digest,
            partitionStart=str(begin),
            parent=old["run"] if prior else None,
        )
        stage("publish")
        publish(folder, snapshot)
        stage("complete")
        status.update(
            ok=True,
            version=version,
            dates=len(days),
            gaps=sum(None in r.values() for r in days),
            duplicates=len(days) - len({r["date"] for r in days}),
        )
    except Exception as exc:
        failed = status["stage"]
        stage(failed)
        reason = str(exc)
        status["reason"] = (
            reason
            if reason
            in {
                "duplicate",
                "units",
                "scope",
                "rights",
                "empty",
                "invalidValue",
                "regression",
                "size",
                "reconcile",
            }
            else failed
        )
        put(folder / "quarantine" / (run + ".json"), dict(status, raw=locals().get("digest")))
        raise
    finally:
        status["finishedAt"] = utc_now().isoformat()
        runs = read_json(folder / "runs.json")
        if scheduled_for:
            put(folder / "history" / (run + ".json"), status)
        put(folder / "runs.json", {**runs, slot: status})
    return version


def weather_root():
    if os.environ.get("PLANTIQ_PROCESSING_PAUSED", "").lower() in {"true", "1", "yes", "on"}:
        raise RuntimeError("Processing paused")
    return Path(os.environ.get("PLANTIQ_WEATHER_DIR", ".weather"))


def run(full=False):
    now = utc_now()
    failed = []
    root = weather_root()
    for code in PILOTS:
        try:
            version = ingest(root, code, now.date() - DAY, "manual", full)
            print(code, version[:12])
        except Exception as exc:
            print(code, type(exc).__name__)
            failed.append(code)
    if failed:
        raise RuntimeError(f"Weather ingestion failed for {failed}")


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    group = parser.add_mutually_exclusive_group()
    group.add_argument("--backfill", action="store_true")
    group.add_argument("--serve", action="store_true")
    args = parser.parse_args()
    if args.serve:
        import asyncio

        from prefect.runner import Runner

        from pipelines.schedule import DEPLOYMENT, daily, schedule

        # A prefetched process must never consume a retry before the one-hour deadline.
        runner = Runner(prefetch_seconds=0, limit=1, pause_on_shutdown=False)
        runner.add_flow(daily, name=DEPLOYMENT, schedule=schedule, paused=False)
        asyncio.run(runner.start())
    else:
        run(full=args.backfill)

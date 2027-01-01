"""Run the two public weather points on a hosted runner with Neon persistence."""

import argparse
import os
import time
from datetime import UTC, datetime, timedelta
from pathlib import Path
from tempfile import TemporaryDirectory

import psycopg
from prefect import flow
from psycopg.types.json import Jsonb

from pipelines import weather
from plantiq.weather import POINTS, read_json


def save(db, snapshot, runs):
    code, version = snapshot["province"], snapshot["version"]
    db.execute(
        "INSERT INTO weather_publications VALUES (%s,%s,%s) ON CONFLICT DO NOTHING",
        (code, version, Jsonb(snapshot)),
    )
    db.execute(
        """INSERT INTO weather_heads VALUES (%s,%s,%s) ON CONFLICT (province)
           DO UPDATE SET version=excluded.version,runs=excluded.runs""",
        (code, version, Jsonb(runs)),
    )
    for status in runs.values():
        db.execute(
            "INSERT INTO weather_run_history VALUES (%s,%s,%s) ON CONFLICT DO NOTHING",
            (code, status["id"], Jsonb(status)),
        )


def refresh(code, planned, retry=False):
    slot = "morning" if planned.hour == 7 else "evening"
    now = weather.utc_now()
    cutoff = planned + timedelta(hours=10 if slot == "morning" else 14)
    if not planned <= now < cutoff:
        raise RuntimeError("Outside the scheduled window")
    with psycopg.connect(os.environ["WEATHER_PUBLISH_URL"]) as db, TemporaryDirectory() as tmp:
        db.execute("SELECT pg_advisory_xact_lock(16100,%s)", (int(code),))
        snapshot, runs = db.execute(
            """SELECT snapshot,runs FROM weather_heads JOIN weather_publications
               USING (province,version) WHERE province=%s""",
            (code,),
        ).fetchone()
        prev = runs.get(slot, {})
        same = prev.get("scheduledFor") == planned.astimezone(UTC).isoformat()
        due = datetime.fromisoformat(prev["retryDue"]) if same and prev.get("retryDue") else None
        if same and not retry:
            return prev["ok"], due
        if retry and (not due or now < due):
            return prev.get("ok", False), None
        folder = Path(tmp) / code
        weather.put(folder / "current.json", snapshot)
        weather.put(folder / "runs.json", runs)
        try:
            weather.ingest(
                Path(tmp),
                code,
                planned.date() - weather.DAY,
                slot,
                scheduled_for=planned.astimezone(UTC),
                retry=prev if retry else None,
            )
        except Exception:
            if read_json(folder / "runs.json") == runs:
                raise
        latest = read_json(folder / "runs.json")
        save(db, read_json(folder / "current.json"), latest)
        status = latest[slot]
        return status["ok"], datetime.fromisoformat(status["retryDue"]) if status.get(
            "retryDue"
        ) else None


@flow(name="plantiq-cloud-weather", log_prints=True)
def daily(slot: str, day: str):
    planned = datetime.fromisoformat(day).replace(
        hour=7 if slot == "morning" else 17, tzinfo=weather.WIB
    )
    failed, retries = set(), []
    for code in POINTS:
        ok, due = refresh(code, planned)
        if not ok:
            failed.add(code)
        if due:
            retries.append((due, code))
    for due, code in sorted(retries):
        time.sleep(max(0, (due - weather.utc_now()).total_seconds()))
        if refresh(code, planned, retry=True)[0]:
            failed.discard(code)
    if failed:
        raise RuntimeError(f"Weather refresh failed for {sorted(failed)}")


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("slot", choices=["morning", "evening"])
    parser.add_argument("day", help="Planned date in Asia/Jakarta")
    args = parser.parse_args()
    daily(args.slot, args.day)

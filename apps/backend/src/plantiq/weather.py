"""Read the local pilot's published, non-private weather snapshots."""

import csv
import json
import re
from datetime import date
from io import BytesIO, StringIO
from pathlib import Path
from typing import Any
from zipfile import ZIP_DEFLATED, ZipFile

# Only public and synthetic worker inputs. Tenant grants live in weather_points.
PILOTS = ("18", "14", "61", "76", "17", "92")
POINTS = {"18": (105.25, -5.43), "17": (102.27, -3.80)}
POWER = "https://power.larc.nasa.gov/api/temporal/daily/point"
REFERENCE = "https://power.larc.nasa.gov/docs/referencing/"
COLUMNS = {
    "date": "UTC day (YYYY-MM-DD)",
    "rain": "Daily corrected precipitation (mm/day)",
    "temp": "Daily mean temperature at 2 m (degrees Celsius)",
}
Record = dict[str, Any]
Seen = dict[str, dict[str, str]]


def advance_seen(previous: dict[str, Record], seen: Seen, rows: list[Record], at: str) -> Seen:
    """Track each current value independently, including genuine zeroes."""
    result: Seen = {}
    for row in rows:
        day = row["date"]
        result[day] = {}
        for key in ("rain", "temp"):
            if row[key] is None:
                continue
            if previous.get(day, {}).get(key) != row[key]:
                result[day][key] = at
            elif key in seen.get(day, {}):
                result[day][key] = seen[day][key]
    return result


def read_json(path: Path) -> Record:
    try:
        obj = json.loads(path.read_bytes())
        if isinstance(obj, dict):
            return obj
    except FileNotFoundError:
        return {}
    raise ValueError("invalid snapshot")


def first_seen(folder: Path, data: Record) -> Seen:
    """Use a checkpoint or replay the linked, validated legacy partitions."""
    if "firstSeen" in data:
        return dict(data["firstSeen"])
    run = data.get("run")
    history: list[tuple[str, list[Record]]] = []
    visited: set[str] = set()
    while isinstance(run, str) and re.fullmatch("[0-9a-f]{32}", run) and run not in visited:
        # Bound work for old snapshots. New publications store a checkpoint.
        if len(visited) >= 800:
            return {}
        visited.add(run)
        meta = read_json(folder / "gold" / f"{run}.json")
        part = read_json(folder / "silver" / f"{run}.json")
        if (
            meta.get("run") != run
            or meta.get("province") != data["province"]
            or meta.get("origin") != data["origin"]
            or not meta.get("raw")
            or meta["raw"] != part.get("raw")
        ):
            return {}
        history.append((meta["fetched"], part["days"]))
        run = meta.get("parent")
        if run is None:
            break
    else:
        return {}
    previous: dict[str, Record] = {}
    seen: Seen = {}
    for at, rows in reversed(history):
        seen.update(advance_seen(previous, seen, rows, at))
        previous.update((row["date"], row) for row in rows)
    if any(previous.get(row["date"]) != row for row in data["days"]):
        return {}
    return seen


def dataset(root: Path, code: str, *, summary: bool = False) -> Record:
    folder = root / code
    current = read_json(folder / "current.json")
    return snapshot_view(current, code, summary, {} if summary else read_json(folder / "runs.json"))


def snapshot_view(current: Record, code: str, summary: bool, runs: Record) -> Record:
    if current:
        if current["province"] != code:
            raise ValueError("inconsistent snapshot")
        if summary:
            return {
                "latest": current["latest"],
                "origin": current["origin"],
                "fetched": current["fetched"],
                "through": current["through"],
            }
    if not summary:
        current["runs"] = runs
    return current


def make_archive(data: Record, start: str, end: str, *, folder: Path | None = None) -> bytes:
    if not data.get("version") or not data.get("rights"):
        raise ValueError("missing metadata")
    if not data["start"] <= start <= end <= data["through"]:
        raise ValueError("outside published range")
    for value in (start, end):
        if date.fromisoformat(value).isoformat() != value:
            raise ValueError("invalid date")
    seen = first_seen(folder, data) if folder else data.get("firstSeen", {})
    daily, gaps = StringIO(), StringIO()
    writer, missing = csv.writer(daily), csv.writer(gaps)
    writer.writerow(
        [*COLUMNS, "province_code", "origin", "rain_first_seen_utc", "temp_first_seen_utc"]
    )
    missing.writerow(["date", "missing_variable"])
    for row in data["days"]:
        if start <= row["date"] <= end:
            times = seen.get(row["date"], {})
            writer.writerow(
                [
                    *(row[col] for col in COLUMNS),
                    data["province"],
                    data["origin"],
                    times.get("rain"),
                    times.get("temp"),
                ]
            )
            for col in ("rain", "temp"):
                if row[col] is None:
                    missing.writerow([row["date"], col])
    manifest = {
        k: data[k]
        for k in (
            "province",
            "version",
            "origin",
            "source",
            "rights",
            "point",
            "fetched",
            "revision",
            "sources",
            "availability",
        )
    }
    manifest.update(start=start, end=end, time_standard="UTC", schema=2, run=data.get("run"))
    buf = BytesIO()
    with ZipFile(buf, "w", ZIP_DEFLATED) as archive:
        archive.writestr("daily.csv", daily.getvalue())
        archive.writestr("missing.csv", gaps.getvalue())
        archive.writestr(
            "columns.json",
            json.dumps(
                {
                    **COLUMNS,
                    "province_code": "BPS province code",
                    "origin": "Gridded reanalysis or synthetic fixture",
                    "rain_first_seen_utc": "First local fetch of this rainfall value since its last change (UTC)",
                    "temp_first_seen_utc": "First local fetch of this temperature value since its last change (UTC)",
                    "null": "Blank means unavailable",
                },
                indent=2,
            ),
        )
        archive.writestr("manifest.json", json.dumps(manifest, indent=2))
    return buf.getvalue()

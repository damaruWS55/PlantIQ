"""Report scheduled weather coverage from the local history. No network access."""

import json
import os
from datetime import datetime, timedelta
from pathlib import Path
from zoneinfo import ZoneInfo

from plantiq.weather import PILOTS, read_json

WIB = ZoneInfo("Asia/Jakarta")


def coverage(root):
    slots = {}
    for code in PILOTS:
        for path in (root / code / "history").glob("*.json"):
            event = read_json(path)
            if not event.get("scheduledFor"):
                continue
            when = datetime.fromisoformat(event["scheduledFor"]).astimezone(WIB)
            if when.hour not in {7, 17} or when.minute:
                continue
            by_point = slots.setdefault(when, {})
            if code not in by_point or event["at"] > by_point[code]["at"]:
                by_point[code] = event
    days = {when.date() for when in slots}
    complete = set()
    summary = []
    for when, points in sorted(slots.items()):
        successful = all(
            code in points and points[code]["ok"] and points[code]["duplicates"] == 0
            for code in PILOTS
        )
        if successful:
            complete.add(when)
        summary.append(
            {
                "scheduled": when.isoformat(),
                "successful": successful,
                "points": {
                    code: {
                        k: event.get(k)
                        for k in ("at", "ok", "version", "gaps", "duplicates", "retryOf")
                    }
                    for code, event in points.items()
                },
            }
        )
    windows = []
    for start in sorted(days):
        if all(
            datetime.combine(start + timedelta(days=i), datetime.min.time(), WIB).replace(hour=h)
            in complete
            for i in range(3)
            for h in (7, 17)
        ):
            windows.append(start.isoformat())
    return {
        "scheduledSlots": len(slots),
        "successfulSlots": len(complete),
        "threeDayWindowsStarting": windows,
        "recent": summary[-6:],
    }


if __name__ == "__main__":
    print(json.dumps(coverage(Path(os.getenv("PLANTIQ_WEATHER_DIR", ".weather"))), indent=2))

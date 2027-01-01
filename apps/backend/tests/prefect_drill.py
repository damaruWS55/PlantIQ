"""Mount this file in a disposable Compose worker. No live source or QA records."""

import asyncio
import os
import time
from datetime import UTC, datetime, timedelta
from pathlib import Path
from tempfile import TemporaryDirectory
from unittest.mock import patch
from uuid import uuid4

import httpx
from prefect.client.orchestration import get_client
from prefect.runner import Runner

from pipelines import schedule, weather


def verify():
    if os.environ.get("PREFECT_API_URL") != "http://prefect:4200/api":
        raise SystemExit("Run only inside the private Compose demo")
    now = datetime.now(UTC)
    planned = now.astimezone(weather.WIB).replace(hour=7, minute=0, second=0, microsecond=0)
    if not planned + timedelta(hours=1) <= now < planned + timedelta(hours=9, minutes=55):
        raise SystemExit("Retry drill requires a valid morning retry window, 08:00–16:55 WIB")
    runner = Runner(prefetch_seconds=0, limit=1, pause_on_shutdown=False)
    schedule.DEPLOYMENT = "retry-drill-" + uuid4().hex
    dep = runner.add_flow(schedule.daily, name=schedule.DEPLOYMENT)
    try:
        with TemporaryDirectory() as directory:
            root = Path(directory)
            os.environ["PLANTIQ_WEATHER_DIR"] = directory
            # Only the time of the simulated failure is shifted. Prefect runs on real time.
            failed_at = datetime.now(UTC) - timedelta(hours=1) + timedelta(seconds=8)
            with (
                patch.object(weather, "utc_now", return_value=failed_at),
                patch.object(weather, "fetch", side_effect=httpx.ConnectError("fixture")),
            ):
                try:
                    weather.ingest(
                        root,
                        "14",
                        planned.date() - weather.DAY,
                        "morning",
                        scheduled_for=planned.astimezone(UTC),
                    )
                except httpx.ConnectError:
                    pass
            path = root / "14" / "runs.json"
            failure = weather.read_json(path)["morning"]
            job = schedule.queue_retry("14", failure)
            assert job.id == schedule.queue_retry("14", failure).id
            due = datetime.fromisoformat(failure["retryDue"])
            assert due - failed_at == timedelta(hours=1)
            assert abs((job.expected_start_time - due).total_seconds()) < 0.01
            time.sleep(max(0, (due - datetime.now(UTC)).total_seconds()) + 1)
            asyncio.run(runner.start(run_once=True))
            report = weather.read_json(path)["morning"]
            assert report["ok"] and report["retryOf"] == failure["id"]
            assert report["attempts"] == ["network"] * 3 + ["success"]
            assert datetime.fromisoformat(report["at"]) >= due and report["duplicates"] == 0
            print("Prefect delivered one scheduled retry, 3600 s delay, synthetic point 14")
    finally:
        with get_client(sync_client=True) as client:
            client.delete_deployment(dep)


if __name__ == "__main__":
    verify()

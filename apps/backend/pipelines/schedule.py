"""Importable entry point for Prefect runner subprocesses."""

from datetime import UTC, date, datetime, timedelta

from prefect import flow
from prefect.context import get_run_context
from prefect.deployments import run_deployment
from prefect.schedules import Cron

from pipelines import weather
from plantiq.weather import PILOTS, read_json

DEPLOYMENT = "daily-weather"
schedule = Cron("0 7,17 * * *", timezone="Asia/Jakarta")


def queue_retry(code, failure):
    due = datetime.fromisoformat(failure["retryDue"])
    return run_deployment(
        name=f"plantiq-weather/{DEPLOYMENT}",
        scheduled_time=due,
        parameters={"retry_code": code, "retry_id": failure["id"]},
        idempotency_key=f"weather-retry-{failure['id']}",
        timeout=0,
        as_subflow=False,
    )


def retry_once(root, code, failed_id):
    if code not in PILOTS:
        raise ValueError("scope")
    previous = read_json(root / code / "runs.json").get("morning", {})
    if not failed_id or previous.get("id") != failed_id or not previous.get("retryDue"):
        return
    due = datetime.fromisoformat(previous["retryDue"])
    now = weather.utc_now()
    scheduled = datetime.fromisoformat(previous["scheduledFor"])
    cutoff = scheduled.astimezone(weather.WIB).replace(hour=17)
    if now < due or now >= cutoff:
        return
    # Claim before I/O so a redelivered job cannot make another network request.
    claim = root / code / "history" / (failed_id + ".claimed")
    try:
        claim.touch(exist_ok=False)
    except FileExistsError:
        return
    weather.ingest(
        root,
        code,
        date.fromisoformat(previous["through"]),
        "morning",
        scheduled_for=scheduled,
        retry=previous,
    )


def scheduled_load(scheduled):
    root = weather.weather_root()
    planned = scheduled.astimezone(weather.WIB)
    if planned.hour not in (7, 17) or planned.minute:
        raise ValueError("Unrecognized weather schedule")
    morning = planned.hour == 7
    slot = "morning" if morning else "evening"
    until = planned + timedelta(hours=10 if morning else 14)
    if not planned <= weather.utc_now() < until:
        raise RuntimeError("Weather schedule outside its time window")
    stamp = planned.astimezone(UTC)
    through = stamp.date() - weather.DAY
    failed = []
    for code in PILOTS:
        path = root / code / "runs.json"
        previous = read_json(path).get(slot, {})
        if previous.get("scheduledFor") == stamp.isoformat():
            if previous.get("retryDue") and datetime.fromisoformat(previous["retryDue"]) < until:
                queue_retry(code, previous)
            continue
        try:
            weather.ingest(root, code, through, slot, scheduled_for=stamp)
        except Exception:
            failed.append(code)
            status = read_json(path).get(slot, {})
            if status.get("retryDue") and datetime.fromisoformat(status["retryDue"]) < until:
                try:
                    queue_retry(code, status)
                except Exception:
                    print("Failed to submit delayed retry for", code)
    if failed:
        raise RuntimeError(f"Weather ingestion failed for {failed}")


@flow(name="plantiq-weather", retries=0)
def daily(retry_code: str | None = None, retry_id: str | None = None):
    if retry_code is not None or retry_id is not None:
        return retry_once(weather.weather_root(), retry_code, retry_id)
    info = get_run_context().flow_run
    if not info.auto_scheduled:
        return weather.run()
    return scheduled_load(info.expected_start_time)

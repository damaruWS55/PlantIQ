from datetime import UTC, datetime, timedelta
from unittest.mock import Mock

import httpx
import pytest

from plantiq.weather import dataset

jobs = pytest.importorskip("pipelines.schedule")
weather = jobs.weather
MORNING = datetime(2026, 12, 30, 0, tzinfo=UTC)
EVENING = MORNING + timedelta(hours=10)


@pytest.fixture
def runner(tmp_path, monkeypatch):
    clock = [MORNING]
    monkeypatch.setenv("PLANTIQ_WEATHER_DIR", str(tmp_path))
    monkeypatch.delenv("PLANTIQ_PROCESSING_PAUSED", raising=False)
    monkeypatch.setattr(weather, "utc_now", lambda: clock[0])
    monkeypatch.setattr(
        weather.time,
        "sleep",
        lambda seconds: clock.__setitem__(0, clock[0] + timedelta(seconds=seconds)),
    )
    monkeypatch.setattr(jobs, "PILOTS", ("14", "61"))
    dispatch = Mock()
    monkeypatch.setattr(jobs, "run_deployment", dispatch)
    return clock, dispatch


@pytest.mark.parametrize("recover", [True, False])
def test_morning_one_delayed_attempt_only_for_failed_point(tmp_path, runner, monkeypatch, recover):
    clock, dispatch = runner
    baseline = weather.ingest(tmp_path, "14", MORNING.date() - 2 * weather.DAY)
    original = weather.fetch
    calls = []

    def fetch(code, start, end):
        calls.append(code)
        if code == "14" and (not recover or calls.count(code) < 4):
            raise httpx.ReadTimeout("fixture")
        return original(code, start, end)

    monkeypatch.setattr(weather, "fetch", fetch)
    with pytest.raises(RuntimeError, match="14"):
        jobs.scheduled_load(MORNING)
    dispatch.assert_called_once()
    queued = dispatch.call_args.kwargs
    current = dataset(tmp_path, "14")
    failed = current["runs"]["morning"]
    assert current["version"] == baseline
    assert calls == ["14", "14", "14", "61"]
    assert queued["timeout"] == 0 and not queued["as_subflow"]
    assert queued["scheduled_time"] == clock[0] + timedelta(hours=1)
    assert queued["idempotency_key"].endswith(failed["id"])
    assert queued["parameters"] == {"retry_code": "14", "retry_id": failed["id"]}
    clock[0] += timedelta(seconds=3599)
    jobs.retry_once(tmp_path, "14", failed["id"])
    assert len(calls) == 4
    clock[0] += timedelta(seconds=1)
    if recover:
        jobs.retry_once(tmp_path, "14", failed["id"])
    else:
        with pytest.raises(httpx.ReadTimeout):
            jobs.retry_once(tmp_path, "14", failed["id"])
    jobs.retry_once(tmp_path, "14", failed["id"])
    jobs.scheduled_load(MORNING)
    assert calls.count("14") == 4 and calls.count("61") == 1
    dispatch.assert_called_once()
    report = dataset(tmp_path, "14")
    result = report["runs"]["morning"]
    assert result["ok"] == recover and len(result["attempts"]) == 4
    assert result["retryOf"] == failed["id"]
    assert result["scheduledFor"] == failed["scheduledFor"]
    assert (report["version"] != baseline) == recover
    if recover:
        assert result["duplicates"] == result["gaps"] == 0
    assert len(list((tmp_path / "14" / "history").glob("*.json"))) == 2
    clock[0] = EVENING
    monkeypatch.setattr(weather, "fetch", original)
    jobs.scheduled_load(EVENING)
    assert dataset(tmp_path, "14")["runs"]["evening"]["ok"]
    assert len({d["date"] for d in dataset(tmp_path, "14")["days"]}) == 394


def test_window_pause_and_stale_delivery(tmp_path, runner, monkeypatch):
    clock, dispatch = runner
    broken = Mock(side_effect=httpx.ConnectError("fixture"))
    monkeypatch.setattr(weather, "fetch", broken)
    with pytest.raises(RuntimeError):
        jobs.scheduled_load(MORNING)
    assert dispatch.call_count == 2
    previous = dispatch.call_args.kwargs["parameters"]
    clock[0] = EVENING
    jobs.retry_once(tmp_path, previous["retry_code"], previous["retry_id"])
    assert broken.call_count == 6
    with pytest.raises(RuntimeError, match="outside"):
        jobs.scheduled_load(MORNING)
    with pytest.raises(RuntimeError):
        jobs.scheduled_load(EVENING)
    assert dispatch.call_count == 2 and broken.call_count == 12
    monkeypatch.setenv("PLANTIQ_PROCESSING_PAUSED", "true")
    with pytest.raises(RuntimeError, match="paused"):
        jobs.daily.fn(**previous)
    assert broken.call_count == 12


def test_invalid_source_does_not_enqueue(runner, monkeypatch):
    _, dispatch = runner
    response = httpx.Response(403, request=httpx.Request("GET", "https://example.test"))
    broken = Mock(
        side_effect=httpx.HTTPStatusError("fixture", request=response.request, response=response)
    )
    monkeypatch.setattr(weather, "fetch", broken)
    with pytest.raises(RuntimeError):
        jobs.scheduled_load(MORNING)
    assert broken.call_count == 2
    dispatch.assert_not_called()


def test_qa_counts_six_consecutive_slots_not_attempts(tmp_path, runner, monkeypatch):
    from pipelines import report

    monkeypatch.setattr(report, "PILOTS", jobs.PILOTS)
    clock, _ = runner
    weather.ingest(tmp_path, "14", MORNING.date() - weather.DAY)
    assert report.coverage(tmp_path)["scheduledSlots"] == 0
    for i in range(3):
        for moment in [MORNING, EVENING]:
            clock[0] = moment + i * weather.DAY
            jobs.scheduled_load(clock[0])
    result = report.coverage(tmp_path)
    assert result["successfulSlots"] == 6
    assert result["threeDayWindowsStarting"] == ["2026-12-30"]
    root = tmp_path / "14" / "history"
    # Directory order can select the unscheduled import or the final slot.
    prior = next(
        event
        for event in map(weather.read_json, root.glob("*.json"))
        if event.get("scheduledFor") and datetime.fromisoformat(event["scheduledFor"]) == MORNING
    )
    weather.put(
        root / "retry.json", dict(prior, at=clock[0].isoformat(), ok=False, retryOf=prior["id"])
    )
    revised = report.coverage(tmp_path)
    assert revised["scheduledSlots"] == 6 and not revised["threeDayWindowsStarting"]

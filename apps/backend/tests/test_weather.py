import csv
import io
import json
import zipfile
from datetime import UTC, date, datetime, timedelta

import pytest

from plantiq.weather import REFERENCE, dataset, first_seen, make_archive

pipeline = pytest.importorskip(
    "pipelines.weather", reason="Run uv run --extra pipeline python -m pytest"
)


def sample(start, end):
    return {
        "header": {
            "time_standard": "UTC",
            "start": start.strftime("%Y%m%d"),
            "end": end.strftime("%Y%m%d"),
            "fill_value": -999,
            "api": {"version": "v1"},
            "sources": ["fixture"],
        },
        "geometry": {"coordinates": [105.25, -5.43]},
        "parameters": {"T2M": {"units": "C"}, "PRECTOTCORR": {"units": "mm/day"}},
        "properties": {
            "parameter": {
                "T2M": {start.strftime("%Y%m%d"): 22},
                "PRECTOTCORR": {start.strftime("%Y%m%d"): 0, end.strftime("%Y%m%d"): -999},
            }
        },
    }


def test_validation():
    start, end = date(2024, 2, 28), date(2024, 3, 1)
    doc = sample(start, end)

    def parse(rights=REFERENCE):
        return pipeline.normalize("18", pipeline.encode(doc), start, end, rights)

    rows, issues, *_ = parse()
    assert len(rows) == 3 and rows[0]["rain"] == 0 and rows[-1]["rain"] is None and not issues
    with pytest.raises(ValueError, match="rights"):
        parse("")
    doc["properties"]["parameter"]["T2M"]["20240229"] = "bad"
    rows, issues, *_ = parse()
    assert len(issues) == 1 and rows[1]["temp"] is None
    doc["parameters"]["T2M"]["units"] = "K"
    with pytest.raises(ValueError, match="units"):
        parse()
    with pytest.raises(ValueError, match="duplicate"):
        pipeline.normalize("18", b'{"x":1,"x":2}', start, end, REFERENCE)


def test_replay_and_last_good(tmp_path, monkeypatch):
    end = date(2024, 12, 31)
    monkeypatch.setattr(pipeline, "fetch", lambda code, a, b: pipeline.encode(sample(a, b)))
    version = pipeline.ingest(tmp_path, "18", end, "morning", True)
    assert pipeline.ingest(tmp_path, "18", end, "evening", True) == version
    data = dataset(tmp_path, "18")
    assert len(data["days"]) == 366
    assert len({r["date"] for r in data["days"]}) == 366
    assert data["runs"]["evening"]["accepted"] == 2
    assert data["runs"]["evening"]["missing"] == 730
    assert len(list((tmp_path / "18" / "gold").glob("*.parquet"))) == 1
    monkeypatch.setattr(pipeline, "fetch", lambda *args: b"{}")
    with pytest.raises(KeyError):
        pipeline.ingest(tmp_path, "18", end, "evening")
    data = dataset(tmp_path, "18")
    assert data["version"] == version and not data["runs"]["evening"]["ok"]
    assert len(list((tmp_path / "18" / "quarantine").glob("*.json"))) == 1
    with zipfile.ZipFile(io.BytesIO(make_archive(data, "2024-01-01", "2024-01-02"))) as archive:
        assert len(archive.namelist()) == 4
        assert len(list(csv.DictReader(archive.read("daily.csv").decode().splitlines()))) == 2
        assert len(list(csv.DictReader(archive.read("missing.csv").decode().splitlines()))) == 2
        assert json.loads(archive.read("manifest.json"))["version"] == version
    monkeypatch.undo()
    assert pipeline.ingest(tmp_path, "14", end) == pipeline.ingest(tmp_path, "14", end)
    assert dataset(tmp_path, "14")["origin"] == "synthetic"


def test_incremental_correction_and_retry(tmp_path, monkeypatch):
    end = date(2024, 12, 31)
    calls = []
    correction = 0

    def fetch(code, start, through):
        calls.append(start)
        if len(calls) == 2:
            raise pipeline.httpx.ReadTimeout("fixture")
        doc = sample(start, through)
        days = [d.strftime("%Y%m%d") for d in pipeline.dates(start, through)]
        doc["header"]["sources"] = ["new" if correction else "old"]
        doc["properties"]["parameter"] = {
            "T2M": dict.fromkeys(days, 22),
            "PRECTOTCORR": dict.fromkeys(days, 0),
        }
        doc["properties"]["parameter"]["PRECTOTCORR"][days[-1]] = correction
        return pipeline.encode(doc)

    monkeypatch.setattr(pipeline, "fetch", fetch)
    monkeypatch.setattr(pipeline.time, "sleep", lambda _: None)
    morning = datetime(2025, 1, 1, tzinfo=UTC)
    evening = morning + timedelta(hours=10)
    monkeypatch.setattr(pipeline, "utc_now", lambda: morning)
    initial = pipeline.ingest(tmp_path, "18", end, "morning")
    monkeypatch.setattr(pipeline, "utc_now", lambda: evening)
    correction = 2
    revised = pipeline.ingest(tmp_path, "18", end, "evening")
    assert calls == [date(2024, 1, 1), date(2024, 12, 25), date(2024, 12, 25)]
    data = dataset(tmp_path, "18")
    assert initial != revised and len(data["days"]) == 366
    assert data["sources"] == ["new", "old"]
    assert data["runs"]["evening"]["attempts"] == ["network", "success"]
    assert data["latest"]["rain"] == 2
    seen = data["firstSeen"]
    assert seen["2024-01-01"]["rain"] == seen["2024-12-30"]["rain"] == morning.isoformat()
    assert seen["2024-12-31"] == {"rain": evening.isoformat(), "temp": morning.isoformat()}
    # A legacy snapshot has only the linked Gold and Silver receipts.
    folder = tmp_path / "18"
    del data["firstSeen"]
    assert first_seen(folder, data) == seen
    with zipfile.ZipFile(io.BytesIO(make_archive(data, str(end), str(end), folder=folder))) as z:
        [row] = csv.DictReader(z.read("daily.csv").decode().splitlines())
        assert row["rain_first_seen_utc"] == evening.isoformat()
        assert row["temp_first_seen_utc"] == morning.isoformat()
        assert json.loads(z.read("manifest.json"))["schema"] == 2
    assert first_seen(folder, dict(data, run="../invalid")) == {}
    monkeypatch.setattr(pipeline, "utc_now", lambda: evening + timedelta(days=1))
    assert pipeline.ingest(tmp_path, "18", end, full=True) == revised
    assert dataset(tmp_path, "18")["firstSeen"] == seen
    correction = -999
    with pytest.raises(ValueError, match="regression"):
        pipeline.ingest(tmp_path, "18", end)
    assert dataset(tmp_path, "18")["version"] == revised


def test_late_reading_and_missing_time(tmp_path, monkeypatch):
    end = date(2024, 12, 31)
    amount = -999

    def fetch(code, start, through):
        doc = sample(start, through)
        doc["properties"]["parameter"]["PRECTOTCORR"]["20241231"] = amount
        return pipeline.encode(doc)

    monkeypatch.setattr(pipeline, "fetch", fetch)
    pipeline.ingest(tmp_path, "18", end)
    assert dataset(tmp_path, "18")["firstSeen"][str(end)] == {}
    amount = 0
    pipeline.ingest(tmp_path, "18", end, full=True)
    data = dataset(tmp_path, "18")
    with zipfile.ZipFile(io.BytesIO(make_archive(data, str(end), str(end)))) as z:
        [row] = csv.DictReader(z.read("daily.csv").decode().splitlines())
        assert row["rain"] == "0" and row["rain_first_seen_utc"] == data["fetched"]
        assert row["temp"] == row["temp_first_seen_utc"] == ""

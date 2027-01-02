import json
import os
from datetime import UTC, datetime, timedelta

import pytest

np = pytest.importorskip("numpy")
pytest.importorskip("rasterio")
pytest.importorskip("shapely")


def test_formulas_masks_and_partial_areas():
    from rasterio.transform import from_origin
    from shapely import box

    from pipelines.imagery import LS, S2, clear_pixels, indices, pixel_areas

    values = indices(*[np.array([v, 0.0]) for v in (0.1, 0.2, 0.3, 0.7, 0.4)])
    for name, reference in {"NDVI": 0.4, "EVI": 1 / 2.75, "NDMI": 3 / 11, "NDWI": -5 / 9}.items():
        assert values[name][0] == pytest.approx(reference, abs=1e-4)
    assert np.isnan(values["NDVI"][1])
    assert np.isnan(indices(*[np.array([v]) for v in (0.2, 0.2, 0, 0.5, 0.4)])["EVI"][0])
    assert np.where(clear_pixels(S2, np.arange(12)))[0].tolist() == [4, 5, 6]
    flags = np.array([1 << i for i in range(8)])
    assert clear_pixels(LS, flags, np.zeros_like(flags)).tolist() == [False] * 6 + [True, True]
    assert not clear_pixels(LS, np.array([64, 64]), np.array([4, 2048])).any()
    areas = pixel_areas(box(0, 0, 1.25, 1), from_origin(0, 1, 1, 1), 1, 2)
    assert areas.tolist() == [[1, 0.25]]
    assert areas[0, 0] / areas.sum() == 0.8


def test_budget_boundaries_and_missing_inputs(tmp_path):
    from pipelines.scene_job import budget

    now = datetime.now(UTC)
    path = tmp_path / "usage.json"
    assert budget(path, now) == "unknown"
    for key in ("storage", "compute", "transfer"):
        for amount, expected in [
            (0.69, "ready"),
            (0.70, "warning"),
            (0.84, "warning"),
            (0.85, "limit"),
        ]:
            snapshot = dict(storage=0, compute=0, transfer=0, checked=now.isoformat())
            snapshot[key] = amount
            path.write_text(json.dumps(snapshot))
            assert budget(path, now) == expected
            assert budget(path, now + timedelta(hours=2)) == "unknown"
        del snapshot[key]
        path.write_text(json.dumps(snapshot))
        assert budget(path, now) == "unknown"


def test_reader_rejects_external_hosts_and_unbounded_reads():
    from pipelines.imagery import S2, Reader, StopProcessing

    obj = Reader(None, budget=10)
    with pytest.raises(StopProcessing):
        obj.get("unused", 11)
    with pytest.raises(ValueError):
        obj.asset(
            {"collection": S2, "assets": {"B04": {"href": "https://example.org/abc.tif"}}}, "B04"
        )


def test_worker_retains_only_latest_mask_and_best_map():
    import psycopg
    from psycopg.conninfo import conninfo_to_dict

    from pipelines.scene_job import save

    options = conninfo_to_dict(os.environ["MIGRATION_URL"].replace("+psycopg", ""))
    assert options["host"] == "127.0.0.1" and options["dbname"] == "plantiq_test"
    with psycopg.connect(**options) as db:
        db.execute("""CREATE TEMP TABLE gis_revisions AS
            SELECT 1 AS tenant_id,2 AS feature_id,3 AS id,'approved' AS state,'synthetic' AS origin""")
        db.execute("""CREATE TEMP TABLE gis_scenes (
            tenant_id int,feature_id int,revision int,scene text primary key,source text,
            platform text,captured timestamptz,resolution int,coverage float8,means jsonb,preview jsonb)""")
        for scene, day, coverage in [
            ("old", 1, 1),
            ("ok", 2, 0.8),
            ("cloud", 3, 0.1),
            ("edge", 2, 0.2),
            ("new", 4, 0.4),
            ("new", 4, 0.4),
        ]:
            save(
                db,
                1,
                2,
                3,
                dict(
                    scene=scene,
                    source="sentinel-2-l2a",
                    platform="test",
                    captured=f"2026-12-0{day}T03:00:00Z",
                    resolution=10,
                    coverage=coverage,
                    means={"NDVI": 0.5} if coverage >= 0.8 else None,
                    preview={"quality": "AQ=="},
                ),
            )
        assert db.execute("SELECT count(*) FROM gis_scenes").fetchone() == (5,)
        assert db.execute(
            "SELECT scene FROM gis_scenes WHERE preview IS NOT NULL ORDER BY scene"
        ).fetchall() == [("new",), ("ok",)]

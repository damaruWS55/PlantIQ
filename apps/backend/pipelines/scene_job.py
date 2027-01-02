"""Daily, opt-in imagery worker. Never use a database owner or an app credential."""

import json
import math
import os
from datetime import UTC, datetime, timedelta
from pathlib import Path
from uuid import UUID

import httpx
import psycopg
from psycopg.types.json import Jsonb

from pipelines.imagery import LS, S2, Reader, StopProcessing, observe


def budget(path, now):
    """A fresh snapshot must include reserved usage for this run, in fractions."""
    try:
        data = json.loads(Path(path).read_text(encoding="utf8"))
        age = now - datetime.fromisoformat(data["checked"])
        values = [data[k] for k in ("storage", "compute", "transfer")]
        if not timedelta(0) <= age < timedelta(hours=1) or not all(
            type(v) in (float, int) and math.isfinite(v) and v >= 0 for v in values
        ):
            return "unknown"
        peak = max(values)
        return "limit" if peak >= 0.85 else "warning" if peak >= 0.70 else "ready"
    except (OSError, ValueError, TypeError, KeyError, OverflowError):
        return "unknown"


def save(db, tenant, feature, revision, obs):
    args = (tenant, feature, revision)
    db.execute(
        """
        INSERT INTO gis_scenes(tenant_id,feature_id,revision,scene,source,platform,captured,
                               resolution,coverage,means,preview)
        SELECT %s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s WHERE EXISTS (
            SELECT 1 FROM gis_revisions WHERE tenant_id=%s AND feature_id=%s AND id=%s
              AND ((origin='synthetic' AND state='submitted') OR state='approved'))
        ON CONFLICT DO NOTHING
    """,
        (
            *args,
            obs["scene"],
            obs["source"],
            obs["platform"],
            obs["captured"],
            obs["resolution"],
            obs["coverage"],
            Jsonb(obs["means"]) if obs["means"] else None,
            Jsonb(obs["preview"]),
            *args,
        ),
    )
    # Keep one qualifying index map plus the newest coverage mask if different.
    db.execute(
        """
        WITH ranked AS (
            SELECT scene,row_number() OVER (ORDER BY (captured AT TIME ZONE 'UTC')::date DESC,
                source DESC,coverage DESC,captured DESC,scene) AS n, means IS NOT NULL AS usable
            FROM gis_scenes WHERE tenant_id=%s AND feature_id=%s AND revision=%s
        ) UPDATE gis_scenes s SET preview=NULL FROM ranked r
        WHERE s.tenant_id=%s AND s.feature_id=%s AND s.revision=%s AND s.scene=r.scene
          AND s.preview IS NOT NULL AND r.n<>1
          AND r.n IS DISTINCT FROM (SELECT min(n) FROM ranked WHERE usable)
    """,
        args * 2,
    )


def check(db, tenant, status):
    db.execute(
        """
        INSERT INTO gis_imagery_checks(tenant_id,status) VALUES (%s,%s)
        ON CONFLICT(tenant_id) DO UPDATE SET status=excluded.status,checked_at=now()
    """,
        (tenant, status),
    )
    return status


def refresh(db, tenant, meters, reader):
    if not db.execute(
        """SELECT public.imagery_publisher(%s) AND NOT rolsuper AND NOT rolbypassrls
           AND current_user=session_user FROM pg_roles WHERE rolname=current_user""",
        (tenant,),
    ).fetchone()[0]:
        raise PermissionError("Dedicated imagery publisher required")
    lock = db.execute(
        "SELECT pg_try_advisory_lock(hashtextextended(%s,9009))", (str(tenant),)
    ).fetchone()[0]
    if not lock:
        return "running"
    try:
        if db.execute(
            """SELECT 1 FROM gis_imagery_checks WHERE tenant_id=%s AND
            (checked_at AT TIME ZONE 'Asia/Jakarta')::date=(now() AT TIME ZONE 'Asia/Jakarta')::date
        """,
            (tenant,),
        ).fetchone():
            return "checked"
        status = budget(meters, datetime.now(UTC))
        if status in ("limit", "unknown"):
            return check(db, tenant, status)
        rows = db.execute(
            """
            SELECT b.feature_id,b.id,ST_AsGeoJSON(b.shape,15)::json,
                ST_XMin(e.shape), ST_YMin(e.shape), ST_XMax(e.shape),ST_YMax(e.shape)
            FROM gis_current b JOIN gis_features f ON f.tenant_id=b.tenant_id AND f.id=b.feature_id
            JOIN gis_current e ON e.tenant_id=f.tenant_id AND e.feature_id=f.estate_id
            WHERE b.tenant_id=%s AND f.kind='block' AND f.province IN ('17','18')
            ORDER BY b.id LIMIT 101
        """,
            (tenant,),
        ).fetchall()
        if len(rows) > 100:
            return check(db, tenant, "limit")
        catalogs = {}
        failed = False
        for feature, revision, geometry, *bounds in rows:
            known = {
                s[0]
                for s in db.execute(
                    """SELECT scene FROM gis_scenes
                WHERE tenant_id=%s AND feature_id=%s AND revision=%s""",
                    (tenant, feature, revision),
                )
            }
            for source in [S2, LS]:
                key = (tuple(bounds), source)
                if key not in catalogs:
                    catalogs[key] = reader.search(bounds, source)
                for item in catalogs[key]:
                    if item["id"] in known:
                        continue
                    status = budget(meters, datetime.now(UTC))
                    if status in ("limit", "unknown"):
                        return check(db, tenant, status)
                    if not intersects(item, geometry):
                        continue
                    try:
                        result = observe(reader, item, geometry)
                    except StopProcessing:
                        raise
                    except Exception:
                        failed = True
                        continue
                    with db.transaction():
                        save(db, tenant, feature, revision, result)
                    known.add(item["id"])
        return check(db, tenant, "failed" if failed else status)
    except StopProcessing:
        return check(db, tenant, "limit")
    except Exception:
        return check(db, tenant, "failed")
    finally:
        db.execute("SELECT pg_advisory_unlock(hashtextextended(%s,9009))", (str(tenant),))


def intersects(item, geometry):
    from shapely.geometry import shape

    return shape(item["geometry"]).intersects(shape(geometry))


def daily():
    # Keep database secrets and short-lived SAS tokens out of Prefect inputs and logs.
    with (
        psycopg.connect(os.environ["PLANTIQ_IMAGERY_URL"], autocommit=True) as db,
        httpx.Client(timeout=20) as client,
    ):
        return refresh(
            db,
            UUID(os.environ["PLANTIQ_IMAGERY_TENANT"]),
            os.getenv("PLANTIQ_IMAGERY_METERS", ""),
            Reader(client),
        )


if __name__ == "__main__":
    import argparse

    from prefect import flow

    args = argparse.ArgumentParser()
    args.add_argument("--serve", action="store_true")
    job = flow(name="plantiq-imagery", retries=0)(daily)
    if args.parse_args().serve:
        job.serve(name="pilot-imagery", cron="20 2 * * *")
    else:
        print(job())

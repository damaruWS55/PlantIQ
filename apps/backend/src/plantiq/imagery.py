"""Read a single revision's numeric series and at most two small private rasters."""

from datetime import UTC
from typing import Any
from uuid import UUID

from sqlalchemy import Connection, text


def series(db: Connection, tenant: UUID, block: UUID, revision: int) -> dict[str, Any] | None:
    args = dict(t=tenant, b=block, r=revision)
    scope = db.execute(
        text("""
        SELECT g.state='submitted' AS provisional,g.origin,c.status,c.checked_at
        FROM gis_revisions g JOIN gis_features f ON f.tenant_id=g.tenant_id AND f.id=g.feature_id
        LEFT JOIN gis_imagery_checks c ON c.tenant_id=g.tenant_id
        WHERE g.tenant_id=:t AND g.feature_id=:b AND g.id=:r AND f.kind='block'
          AND ((g.state='submitted' AND g.origin='synthetic') OR EXISTS
            (SELECT FROM gis_current cur WHERE cur.tenant_id=g.tenant_id AND cur.id=g.id))
    """),
        args,
    ).first()
    if not scope:
        return None
    # Include the most recent clear observation even after a long cloudy period.
    rows = (
        db.execute(
            text("""
        WITH daily AS (
          SELECT DISTINCT ON ((captured AT TIME ZONE 'UTC')::date,source)
              scene,source,platform,captured,resolution,coverage,means
          FROM gis_scenes WHERE tenant_id=:t AND feature_id=:b AND revision=:r
          ORDER BY (captured AT TIME ZONE 'UTC')::date,source,coverage DESC,captured DESC,scene
        ), ranked AS (
          SELECT scene,source,platform,captured,resolution,coverage,means,
            row_number() OVER w AS n,
            row_number() OVER (PARTITION BY (means IS NOT NULL) ORDER BY
              (captured AT TIME ZONE 'UTC')::date DESC,source DESC,captured DESC,scene) AS rank
          FROM daily
          WINDOW w AS (ORDER BY (captured AT TIME ZONE 'UTC')::date DESC,source DESC,captured DESC,scene)
        ) SELECT scene,source,platform,captured,resolution,coverage,means
          FROM ranked WHERE n<=90 OR (means IS NOT NULL AND rank=1) ORDER BY n
    """),
            args,
        )
        .mappings()
        .all()
    )
    items = [{**row, "captured": row["captured"].astimezone(UTC).isoformat()} for row in rows]
    best = next((s for s in items if s["means"]), None)
    ids = {s["scene"] for s in [*items[:1], best] if s}
    images = {}
    if ids:
        images = dict(
            db.execute(
                text("""
            SELECT scene,preview FROM gis_scenes WHERE tenant_id=:t AND feature_id=:b
              AND revision=:r AND scene=ANY(:ids) AND preview IS NOT NULL
        """),
                dict(**args, ids=list(ids)),
            )
            .tuples()
            .all()
        )
    return dict(
        provisional=scope.provisional,
        origin=scope.origin,
        status=scope.status or "unknown",
        checked=scope.checked_at.isoformat() if scope.checked_at else None,
        observations=items,
        images=images,
    )

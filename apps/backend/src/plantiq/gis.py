"""Tenant-scoped PostGIS boundary commands and map queries."""

from typing import Annotated, Any, Literal
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field, model_validator
from sqlalchemy import Connection, text

Province = Annotated[
    str, Field(pattern=r"^(1[1-9]|21|3[1-6]|5[1-3]|6[1-5]|7[1-6]|8[12]|9[124567])$")
]
FeatureKind = Literal["estate", "block"]
Longitude = Annotated[float, Field(strict=True, ge=-180, le=180)]
Latitude = Annotated[float, Field(strict=True, ge=-90, le=90)]
Ring = Annotated[list[tuple[Longitude, Latitude]], Field(min_length=4, max_length=10000)]
Rings = Annotated[list[Ring], Field(min_length=1)]
RevisionId = Annotated[int, Field(strict=True, gt=0, lt=2**63)]


class Input(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)


class Polygon(Input):
    type: Literal["Polygon"]
    coordinates: Rings


class MultiPolygon(Input):
    type: Literal["MultiPolygon"]
    coordinates: list[Rings] = Field(min_length=1)


class Shape(Input):
    geometry: Polygon | MultiPolygon = Field(discriminator="type")
    source: str = Field(min_length=1, max_length=200, pattern=r"^[^\x00]+$")
    origin: Literal["synthetic", "survey", "public"]

    @model_validator(mode="after")
    def check_rings(self) -> "Shape":
        polygons = (
            [self.geometry.coordinates]
            if isinstance(self.geometry, Polygon)
            else self.geometry.coordinates
        )
        points = 0
        for polygon in polygons:
            for ring in polygon:
                points += len(ring)
                if points > 10000 or ring[0] != ring[-1]:
                    raise ValueError("gisInvalid")
        return self


class Create(Shape):
    kind: Literal["create"]
    featureType: FeatureKind
    code: str = Field(pattern="^[A-Z0-9][A-Z0-9-]{1,63}$")
    province: Province
    estate: UUID | None = None
    site: UUID | None = None

    @model_validator(mode="after")
    def check_parent(self) -> "Create":
        if (self.featureType == "block") != (self.estate is not None):
            raise ValueError("gisInvalid")
        return self


class Revise(Shape):
    kind: Literal["revise"]
    feature: UUID
    baseRevision: RevisionId


class Target(Input):
    feature: UUID
    revision: RevisionId
    version: int = Field(strict=True, gt=0, lt=2**31 - 1)


class Save(Target, Shape):
    kind: Literal["save"]


class Submit(Target):
    kind: Literal["submit"]


class Review(Target):
    kind: Literal["review"]
    decision: Literal["approved", "rejected"]
    reason: str = Field(min_length=1, max_length=500, pattern=r"^[^\x00]+$")


Command = Annotated[Create | Revise | Save | Submit | Review, Field(discriminator="kind")]


def change(db: Connection, tenant: UUID, body: Command) -> dict[str, Any] | None:
    args = body.model_dump(exclude={"geometry"})
    args["tenant"] = tenant
    if isinstance(body, Shape):
        args["geojson"] = body.geometry.model_dump_json()
    if isinstance(body, Create):
        args["feature"] = db.scalar(
            text("""
                INSERT INTO gis_features(tenant_id,kind,code,province,estate_id,site_id)
                VALUES (:tenant,:featureType,:code,:province,:estate,:site) RETURNING id
            """),
            args,
        )
    if isinstance(body, Revise):
        # Keep concurrent attempts to branch the same closed revision in order.
        db.execute(
            text("SELECT pg_advisory_xact_lock(hashtextextended(:key, 7008))"),
            dict(key=str(body.feature)),
        )
        latest = db.execute(
            text("""
                SELECT id,state FROM gis_revisions WHERE tenant_id=:tenant AND feature_id=:feature
                ORDER BY id DESC LIMIT 1
            """),
            args,
        ).first()
        if not latest or latest.id != body.baseRevision or latest.state in ("draft", "submitted"):
            return None
    if isinstance(body, (Create, Revise)):
        query = """
            INSERT INTO gis_revisions(tenant_id,feature_id,shape,source,origin)
            VALUES (:tenant,:feature,ST_Multi(ST_GeomFromGeoJSON(:geojson)),:source,:origin)
        """
    else:
        if isinstance(body, Save):
            update = "shape=ST_Multi(ST_GeomFromGeoJSON(:geojson)),source=:source,origin=:origin"
        elif isinstance(body, Review):
            update = "state=:decision,reason=:reason"
        else:
            update = "state='submitted'"
        args["expected"] = "submitted" if isinstance(body, Review) else "draft"
        query = f"""
            UPDATE gis_revisions SET {update}, version=version+1
            WHERE tenant_id=:tenant AND feature_id=:feature AND id=:revision
                AND version=:version AND state=:expected
        """
    row = db.execute(
        text(query + " RETURNING feature_id,id,version,state,area_m2"), args
    ).one_or_none()
    if row is None:
        return None
    return dict(
        feature=str(row.feature_id),
        revision=row.id,
        version=row.version,
        state=row.state,
        areaM2=row.area_m2,
    )


class Filters(Input):
    province: Province | None = None
    estate: UUID | None = None
    featureType: FeatureKind | None = None


class Search(Filters):
    view: Literal["current", "open", "latest", "history", "overlaps"] = "current"
    feature: UUID | None = None
    bbox: str | None = Field(default=None, max_length=120)
    before: int | None = Field(default=None, gt=0, lt=2**63)
    afterNeighbor: UUID | None = None
    limit: int = Field(default=10, ge=1, le=20)

    @model_validator(mode="after")
    def check_search(self) -> "Search":
        if self.view in ("history", "overlaps") and self.feature is None:
            raise ValueError("gisInvalid")
        if self.view == "overlaps" and self.model_fields_set - {
            "view",
            "feature",
            "afterNeighbor",
            "limit",
        }:
            raise ValueError("gisInvalid")
        if self.view != "overlaps" and self.afterNeighbor:
            raise ValueError("gisInvalid")
        if self.bbox is not None:
            west, south, east, north = map(float, self.bbox.split(","))
            if not (-180 <= west < east <= 180 and -90 <= south < north <= 90):
                raise ValueError("gisInvalid")
        return self


FILTERS = """
    AND (CAST(:province AS text) IS NULL OR f.province=:province)
    AND (CAST(:estate AS uuid) IS NULL OR coalesce(f.estate_id,f.id)=:estate)
    AND (CAST(:featureType AS text) IS NULL OR f.kind=:featureType)
"""


def browse(db: Connection, actor: UUID, params: Search) -> dict[str, Any]:
    if params.view == "overlaps" and params.feature:
        return overlaps(db, params.feature, params.afterNeighbor, params.limit)
    args = params.model_dump()
    args.update(actor=actor, fetch=params.limit + 1)
    table = "gis_current" if params.view == "current" else "gis_revisions"
    where = FILTERS
    if params.view == "open":
        where += " AND r.state IN ('draft','submitted')"
    elif params.view == "latest":
        where += """ AND NOT EXISTS (
            SELECT 1 FROM gis_revisions n WHERE n.tenant_id=r.tenant_id
            AND n.feature_id=r.feature_id AND n.id>r.id
        )"""
    if params.feature:
        where += " AND f.id=:feature"
    if params.before:
        where += " AND r.id<:before"
    if params.bbox:
        west, south, east, north = map(float, params.bbox.split(","))
        args.update(west=west, south=south, east=east, north=north)
        where += " AND ST_Intersects(r.shape,ST_MakeEnvelope(:west,:south,:east,:north,4326))"
    rows = db.execute(
        text(f"""
        SELECT r.id, r.feature_id, ST_AsGeoJSON(r.shape,15)::json AS geometry,
            json_build_object(
                'code',f.code,'province',f.province,'featureType',f.kind,
                'estate',f.estate_id,'site',f.site_id,'revision',r.id,'version',r.version,
                'state',r.state,'origin',r.origin,'source',r.source,'areaM2',r.area_m2,
                'hasEarlier',EXISTS (
                    SELECT 1 FROM gis_revisions prev WHERE prev.tenant_id=r.tenant_id
                    AND prev.feature_id=r.feature_id AND prev.id<r.id),
                'parentReady',f.estate_id IS NULL OR EXISTS (
                    SELECT 1 FROM gis_current p WHERE p.tenant_id=f.tenant_id
                    AND p.feature_id=f.estate_id),
                'editedAt',r.edited_at,'submittedAt',r.submitted_at,'submittedBy',r.submitted_by,
                'reviewedAt',r.reviewed_at,'reviewedBy',r.reviewed_by,'reason',r.reason,
                'canReview',r.state='submitted' AND NOT (:actor=ANY(r.contributors))
                    AND EXISTS (SELECT 1 FROM gis_reviewers g JOIN memberships m
                        USING (tenant_id,actor_id) WHERE g.actor_id=:actor
                        AND g.tenant_id=r.tenant_id AND m.role IN ('admin','analyst'))
            ) AS properties
        FROM {table} r JOIN gis_features f ON f.tenant_id=r.tenant_id AND f.id=r.feature_id
        WHERE true {where}
        ORDER BY r.id DESC LIMIT :fetch
    """),
        args,
    ).all()
    page = rows[: params.limit]
    return dict(
        type="FeatureCollection",
        features=[
            dict(
                type="Feature",
                id=str(row.feature_id),
                geometry=row.geometry,
                properties=row.properties,
            )
            for row in page
        ],
        nextBefore=page[-1].id if len(rows) > params.limit else None,
    )


def overlaps(db: Connection, feature: UUID, after: UUID | None, limit: int) -> dict[str, Any]:
    rows = db.execute(
        text("""
        SELECT revision_id,neighbor_id,area_m2,ST_AsGeoJSON(intersection,15)::json AS geometry
        FROM gis_overlaps WHERE feature_id=:feature
          AND (CAST(:after AS uuid) IS NULL OR neighbor_id>:after)
        ORDER BY neighbor_id LIMIT :fetch
    """),
        dict(feature=feature, after=after, fetch=limit + 1),
    ).all()
    return dict(
        type="FeatureCollection",
        features=[
            dict(
                type="Feature",
                geometry=row.geometry,
                properties=dict(
                    neighbor=str(row.neighbor_id), revision=row.revision_id, areaM2=row.area_m2
                ),
            )
            for row in rows[:limit]
        ],
        nextNeighbor=str(rows[limit - 1].neighbor_id) if len(rows) > limit else None,
    )


def tile(db: Connection, filters: Filters, z: int, x: int, y: int) -> bytes:
    args = filters.model_dump()
    args.update(z=z, x=x, y=y)
    data = db.scalar(
        text(f"""
        WITH bounds AS (SELECT ST_TileEnvelope(:z,:x,:y) AS box),
        items AS (
            SELECT f.id::text AS feature, f.kind, f.code, r.id AS revision, r.origin,
                ST_AsMVTGeom(ST_Transform(r.shape,3857),b.box,4096,0,true) AS geom
            FROM gis_current r JOIN gis_features f
              ON f.tenant_id=r.tenant_id AND f.id=r.feature_id
            CROSS JOIN bounds b
            WHERE ST_Intersects(r.shape,ST_Transform(b.box,4326)) {FILTERS}
        )
        SELECT ST_AsMVT(items,'boundaries',4096,'geom') FROM items
    """),
        args,
    )
    return bytes(data or b"")

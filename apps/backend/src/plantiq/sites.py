"""Simulation-only candidate profiles within the verified database transaction."""

import json
import re
from datetime import UTC, date, datetime
from decimal import Decimal
from io import BytesIO
from typing import Annotated, Any, Literal
from uuid import UUID
from zipfile import ZIP_DEFLATED, ZipFile

from pydantic import BaseModel, ConfigDict, Field, model_validator
from sqlalchemy import Connection, text

from plantiq.weather import PILOTS

UNITS = {
    "elevation_m": "m",
    "slope_pct": "%",
    "cover": None,
    "soil_type": None,
    "soil_ph": "pH",
    "drainage": None,
    "road_distance_m": "m",
    "water_distance_m": "m",
}
CHOICES = {
    "cover": ("mixedCover", "cultivated", "forest"),
    "soil_type": ("loam", "clay", "sand"),
    "drainage": ("poor", "moderate", "good"),
}


class Input(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)


class NewSite(Input):
    kind: Literal["create"]
    code: str = Field(pattern=r"^[A-Z0-9][A-Z0-9-]{1,31}$")
    province: str = Field(pattern=r"^[0-9]{2}$")


class Sample(Input):
    kind: Literal["add"]
    site: UUID
    attribute: str
    value: str = Field(min_length=1, max_length=32)
    source: str = Field(min_length=1, max_length=120)
    observed: date

    @model_validator(mode="after")
    def check_sample(self) -> "Sample":
        key = self.attribute
        if key not in UNITS or self.observed > datetime.now(UTC).date():
            raise ValueError("invalid")
        if key in CHOICES:
            if self.value not in CHOICES[key]:
                raise ValueError("invalid")
        else:
            if not re.fullmatch(r"-?\d{1,8}(\.\d{1,4})?", self.value):
                raise ValueError("invalid")
            number = Decimal(self.value)
            if (key != "elevation_m" and number < 0) or (key == "soil_ph" and number > 14):
                raise ValueError("invalid")
            self.value = format(number.normalize(), "f") if number else "0"
        return self


class Decision(Input):
    kind: Literal["review"]
    site: UUID
    revision: int = Field(gt=0, lt=2**63)
    chosen: int = Field(gt=0, lt=2**63)
    reason: str = Field(min_length=1, max_length=500)


Command = Annotated[NewSite | Sample | Decision, Field(discriminator="kind")]


def points(db: Connection) -> list[str]:
    return [
        p
        for p in db.scalars(text("SELECT province FROM weather_points ORDER BY priority"))
        if p in PILOTS
    ]


def profile(db: Connection, site: UUID, actor: UUID) -> dict[str, Any] | None:
    row = db.execute(
        text("""
        SELECT code,province FROM candidate_sites WHERE id=:id
    """),
        dict(id=site),
    ).one_or_none()
    if not row:
        return None
    reviewer = db.scalar(
        text("""
        SELECT EXISTS (SELECT 1 FROM site_reviewers r JOIN memberships m USING (tenant_id,actor_id)
          WHERE actor_id=:actor AND m.role IN ('admin','analyst'))
    """),
        dict(actor=actor),
    )
    groups: dict[tuple[str, date], dict[str, Any]] = {}
    history = []
    records = db.execute(
        text("""
        SELECT o.*,d.chosen,d.reviewer,d.decided_at,d.reason
        FROM site_observations o LEFT JOIN site_decisions d
        ON (d.tenant_id,d.site_id,d.revision)=(o.tenant_id,o.site_id,o.id)
        WHERE o.site_id=:id ORDER BY o.observed_on DESC,o.id
    """),
        dict(id=site),
    )
    for item in records:
        group = groups.setdefault(
            (item.attribute, item.observed_on),
            dict(
                attribute=item.attribute,
                observed=item.observed_on.isoformat(),
                samples=[],
                canReview=bool(reviewer),
            ),
        )
        group["samples"].append(
            dict(
                id=item.id,
                value=item.value,
                source=item.source,
                origin=item.origin,
                entered=item.entered_at.isoformat(),
            )
        )
        group["canReview"] &= item.entered_by != actor
        group["revision"] = item.id
        group["chosen"] = item.chosen
        if item.chosen:
            history.append(
                dict(
                    attribute=item.attribute,
                    observed=group["observed"],
                    revision=item.id,
                    chosen=item.chosen,
                    reviewer=str(item.reviewer),
                    reason=item.reason,
                    at=item.decided_at.isoformat(),
                )
            )
    for group in groups.values():
        samples = group["samples"]
        conflict = len({o["value"] for o in samples}) > 1
        group["pending"] = conflict and group["chosen"] is None
        group["canReview"] &= group["pending"]
        group["reference"] = next(
            (s["value"] for s in samples if not conflict or s["id"] == group["chosen"]), None
        )
    return dict(
        id=str(site),
        version=f"{max((g['revision'] for g in groups.values()), default=0)}-{len(history)}",
        code=row.code,
        province=row.province,
        weatherPoint=row.province,
        origin="synthetic",
        units=UNITS,
        groups=list(groups.values()),
        history=sorted(history, key=lambda d: d["at"], reverse=True),
    )


def browse(
    db: Connection, actor: UUID, province: str, selected: UUID | None
) -> dict[str, Any] | None:
    rows = db.execute(
        text("""
        SELECT id,code,province FROM candidate_sites
        WHERE (:p='' OR province=:p) ORDER BY created_at,code LIMIT 100
    """),
        dict(p=province),
    ).all()
    if selected and not any(r.id == selected for r in rows):
        return None
    return dict(
        points=points(db),
        sites=[dict(id=str(r.id), code=r.code, province=r.province) for r in rows],
        profile=profile(db, selected or rows[0].id, actor) if rows else None,
    )


def change(db: Connection, tenant: UUID, actor: UUID, body: Command) -> UUID | None:
    # Serialize competing submissions, including first creation and review vs. new evidence.
    db.execute(
        text("SELECT pg_advisory_xact_lock(hashtextextended(:key,0))"),
        dict(key="sites:" + str(tenant)),
    )
    args: dict[str, Any] = dict(t=tenant, a=actor, **body.model_dump())
    if isinstance(body, NewSite):
        if (
            body.province not in points(db)
            or db.scalar(text("SELECT count(*) FROM candidate_sites")) >= 100
        ):
            return None
        result: UUID | None = db.scalar(
            text("""
            INSERT INTO candidate_sites(tenant_id,province,code,entered_by)
            VALUES (:t,:province,:code,:a) ON CONFLICT DO NOTHING RETURNING id
        """),
            args,
        )
        return result
    if isinstance(body, Sample):
        inserted = db.scalar(
            text("""
            INSERT INTO site_observations
              (tenant_id,site_id,attribute,value,source,observed_on,entered_by)
            SELECT :t,id,:attribute,:value,:source,:observed,:a FROM candidate_sites
            WHERE id=:site AND (SELECT count(*) FROM site_observations WHERE site_id=:site)<500
            ON CONFLICT DO NOTHING RETURNING id
        """),
            args,
        )
        return body.site if inserted else None
    current = profile(db, body.site, actor)
    if not current or not any(
        g["canReview"]
        and g["revision"] == body.revision
        and any(s["id"] == body.chosen for s in g["samples"])
        for g in current["groups"]
    ):
        return None
    db.execute(
        text("""
        INSERT INTO site_decisions(tenant_id,site_id,revision,chosen,reviewer,reason)
        VALUES (:t,:site,:revision,:chosen,:a,:reason)
    """),
        args,
    )
    return body.site


def archive(data: dict[str, Any]) -> bytes:
    for group in data["groups"]:
        group.pop("canReview", None)
    for decision in data["history"]:
        decision.pop("reviewer", None)
    buf = BytesIO()
    with ZipFile(buf, "w", ZIP_DEFLATED) as out:
        out.writestr("profile.json", json.dumps(data, indent=2, ensure_ascii=False))
    return buf.getvalue()

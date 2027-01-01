"""Provision two synthetic pilot workspaces on an isolated demo database."""

import os
import sys
from getpass import getpass

from sqlalchemy import Connection, create_engine, text

from plantiq.access import passwords


def seed_sites(db: Connection) -> None:
    """Idempotent local fixtures. Never grant review rights to real accounts."""
    for tenant, points in {
        "Lampung": ("18", "14", "61", "76"),
        "Bengkulu": ("17", "92"),
    }.items():
        tid = db.execute(text("SELECT id FROM tenants WHERE name=:t"), {"t": tenant}).scalar_one()
        for priority, province in enumerate(points):
            args = dict(t=tid, p=province, n=priority)
            db.execute(
                text("""
                INSERT INTO weather_points VALUES (:t,:p,:n) ON CONFLICT DO NOTHING
            """),
                args,
            )
            for i in range(2 if priority == 0 else 1):
                site = db.execute(
                    text("""
                    INSERT INTO candidate_sites(tenant_id,province,code)
                    VALUES (:t,:p,:code) ON CONFLICT DO NOTHING RETURNING id
                """),
                    dict(**args, code=f"SIM-{province}-0{i + 1}"),
                ).scalar_one_or_none()
                if site is None:
                    continue
                rows = [
                    ("elevation_m", str(58 + priority * 10 + i * 15)),
                    ("slope_pct", str(8 + priority + i * 3)),
                    ("soil_ph", "5.2" if i == 0 else "6.1"),
                    ("soil_type", "loam"),
                    ("cover", "mixedCover"),
                    ("drainage", "moderate"),
                ]
                samples = [dict(key=k, value=v, source="SIM-A") for k, v in rows]
                if i == priority == 0:
                    samples.append(dict(key="soil_ph", value="5.8", source="SIM-B"))
                db.execute(
                    text("""
                    INSERT INTO site_observations
                      (tenant_id,site_id,attribute,observed_on,value,source)
                    VALUES (:t,:site,:key,DATE '2026-12-01',:value,:source)
                """),
                    [dict(t=tid, site=site, **s) for s in samples],
                )
        db.execute(
            text("""
            INSERT INTO site_reviewers(tenant_id,actor_id,designation)
            SELECT m.tenant_id,m.actor_id,'owner' FROM memberships m
            JOIN accounts a ON m.actor_id=a.id
            WHERE m.tenant_id=:t AND a.email='admin@example.test'
              AND m.role IN ('admin','analyst') ON CONFLICT DO NOTHING
        """),
            dict(t=tid),
        )


def seed(db: Connection, password: str) -> None:
    # The centers are illustrative city reference points, never estate locations.
    db.execute(
        text("""
        INSERT INTO tenants(name,center) VALUES
          ('Lampung',ST_SetSRID(ST_Point(105.25,-5.43),4326)),
          ('Bengkulu',ST_SetSRID(ST_Point(102.27,-3.80),4326))
    """)
    )
    for name, roles in {
        "admin": {"Lampung": "admin", "Bengkulu": "analyst"},
        "audit": {"Lampung": "auditor"},
        "analyst": {"Bengkulu": "analyst"},
    }.items():
        actor = db.execute(
            text("""
            INSERT INTO accounts(email,password_hash) VALUES (:email,:password) RETURNING id
        """),
            {"email": name + "@example.test", "password": passwords.hash(password)},
        ).scalar_one()
        for region, role in roles.items():
            db.execute(
                text("""
                INSERT INTO memberships SELECT :actor,id,:role FROM tenants WHERE name=:region
            """),
                dict(actor=actor, role=role, region=region),
            )

    seed_sites(db)


if __name__ == "__main__":
    engine = create_engine(os.environ["MIGRATION_URL"], hide_parameters=True)
    if engine.url.database not in {
        "plantiq_demo",
        "plantiq_test",
        "plantiq",
    } or engine.url.host not in {"127.0.0.1", "localhost"}:
        raise SystemExit("Use a dedicated local demo database")
    with engine.begin() as db:
        if sys.argv[1:] == ["--sites-only"]:
            seed_sites(db)
            db.commit()
            raise SystemExit(0)
        if db.execute(text("SELECT count(*) FROM accounts")).scalar_one():
            raise SystemExit("Already provisioned")
        password = getpass("New local demo password (16+ characters): ")
        if not 16 <= len(password) <= 256:
            raise SystemExit("Invalid length")
        seed(db, password)

"""Provision two synthetic pilot workspaces on an isolated demo database."""

import os
from getpass import getpass

from sqlalchemy import Connection, create_engine, text

from plantiq.access import passwords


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


if __name__ == "__main__":
    engine = create_engine(os.environ["MIGRATION_URL"], hide_parameters=True)
    if engine.url.database not in {
        "plantiq_demo",
        "plantiq_test",
        "plantiq",
    } or engine.url.host not in {"127.0.0.1", "localhost"}:
        raise SystemExit("Use a dedicated local demo database")
    with engine.begin() as db:
        if db.execute(text("SELECT count(*) FROM accounts")).scalar_one():
            raise SystemExit("Already provisioned")
        password = getpass("New local demo password (16+ characters): ")
        if not 16 <= len(password) <= 256:
            raise SystemExit("Invalid length")
        seed(db, password)

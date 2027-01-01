"""Local-only backup drill with two fresh databases and synthetic accounts."""

import os
import secrets
import subprocess
from pathlib import Path
from tempfile import TemporaryDirectory

from alembic import command
from alembic.config import Config
from sqlalchemy import create_engine, text
from sqlalchemy.engine import make_url

from plantiq.demo import seed

TABLES = [
    "weather_points",
    "candidate_sites",
    "site_observations",
    "site_reviewers",
    "site_decisions",
]


def snapshot(engine):
    with engine.connect() as db:
        return [
            db.scalar(text(f"SELECT jsonb_agg(to_jsonb(t) ORDER BY to_jsonb(t)) FROM {table} t"))
            for table in TABLES
        ]


def verify():
    original = os.environ["MIGRATION_URL"]
    url = make_url(original)
    if url.host != "127.0.0.1" or url.database != "plantiq_test" or not url.port:
        raise RuntimeError("Requires an explicit local plantiq_test migration URL")
    suffix = secrets.token_hex(8)
    source, target = "plantiq_src_" + suffix, "plantiq_dst_" + suffix
    control = create_engine(url.set(database="postgres"), isolation_level="AUTOCOMMIT")
    created = []
    env = {
        **os.environ,
        "PGHOST": url.host,
        "PGPORT": str(url.port),
        "PGUSER": url.username or "",
        "PGPASSWORD": url.password or "",
    }
    with control.connect() as conn, TemporaryDirectory() as scratch:
        try:
            for name in [source, target]:
                conn.execute(text(f"CREATE DATABASE {name}"))
                created.append(name)
            os.environ["MIGRATION_URL"] = url.set(database=source).render_as_string(
                hide_password=False
            )
            command.upgrade(Config("alembic.ini"), "head")
            src = create_engine(url.set(database=source))
            with src.begin() as db:
                seed(db, secrets.token_urlsafe(24))
                db.execute(
                    text("""
                    INSERT INTO site_decisions(tenant_id,site_id,revision,chosen,reviewer,reason)
                    SELECT o.tenant_id,o.site_id,max(o.id),min(o.id),r.actor_id,'Restore fixture'
                    FROM site_observations o JOIN site_reviewers r USING (tenant_id)
                    WHERE o.attribute='soil_ph'
                    GROUP BY o.tenant_id,o.site_id,r.actor_id HAVING count(*)>1
                """)
                )
            before = snapshot(src)
            src.dispose()
            dump = Path(scratch) / "sites.dump"
            subprocess.run(["pg_dump", "-w", "-Fc", "-f", dump, source], env=env, check=True)
            subprocess.run(
                ["pg_restore", "-w", "--exit-on-error", "-d", target, dump], env=env, check=True
            )
            dst = create_engine(url.set(database=target))
            after = snapshot(dst)
            dst.dispose()
            if before != after or not after[-1]:
                raise RuntimeError("Restored rows differ or decision fixture missing")
            print("Restored matching rows:", dict(zip(TABLES, map(len, after), strict=True)))
        finally:
            os.environ["MIGRATION_URL"] = original
            for name in created:
                conn.execute(text(f"DROP DATABASE {name} WITH (FORCE)"))


if __name__ == "__main__":
    verify()

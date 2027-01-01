"""Bootstrap only the private PostgreSQL instance in the Compose demo."""

import os
import re

from alembic import command
from alembic.config import Config
from sqlalchemy import create_engine, text

from plantiq.demo import seed, seed_sites


def main():
    engine = create_engine(os.environ["MIGRATION_URL"], hide_parameters=True)
    if engine.url.host != "database" or engine.url.database != "plantiq_demo":
        raise SystemExit("Use the isolated Compose demo database")
    password = os.environ["RUNTIME_PASSWORD"]
    demo = os.environ["DEMO_PASSWORD"]
    if not re.fullmatch("[a-f0-9]{48}", password) or not 16 <= len(demo) <= 256:
        raise SystemExit("Invalid demo configuration")
    with engine.begin() as db:
        if not db.scalar(text("SELECT 1 FROM pg_roles WHERE rolname='plantiq_app'")):
            # Utility statements cannot use SQL bind parameters. Accept only generated hex.
            db.exec_driver_sql("CREATE ROLE plantiq_app LOGIN PASSWORD '" + password + "'")
    command.upgrade(Config("alembic.ini"), "head")
    with engine.begin() as db:
        if not db.scalar(text("SELECT 1 FROM accounts LIMIT 1")):
            seed(db, demo)
        else:
            seed_sites(db)


if __name__ == "__main__":
    main()

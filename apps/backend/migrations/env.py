import os

from alembic import context
from sqlalchemy import create_engine
from sqlalchemy.pool import NullPool

# Never pass the migration credential to the API.
with create_engine(os.environ["MIGRATION_URL"], poolclass=NullPool).connect() as connection:
    context.configure(connection=connection)
    with context.begin_transaction():
        context.run_migrations()

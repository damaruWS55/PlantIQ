"""Persist published weather snapshots independently of the API deployment."""

from alembic import op

revision = "0006"
down_revision = "0005"


def upgrade():
    op.execute("""
        CREATE TABLE weather_publications (
            province text NOT NULL CHECK (province IN ('17','18')),
            version text NOT NULL,
            snapshot jsonb NOT NULL,
            PRIMARY KEY (province, version),
            CHECK (snapshot->>'province' = province AND snapshot->>'version' = version)
        );
        CREATE TABLE weather_heads (
            province text PRIMARY KEY, version text NOT NULL, runs jsonb NOT NULL,
            FOREIGN KEY (province,version) REFERENCES weather_publications
        );
        CREATE TABLE weather_run_history (
            province text NOT NULL REFERENCES weather_heads(province),
            run_id text NOT NULL, status jsonb NOT NULL,
            PRIMARY KEY (province,run_id)
        );
        ALTER TABLE weather_publications ENABLE ROW LEVEL SECURITY;
        ALTER TABLE weather_heads ENABLE ROW LEVEL SECURITY;
        CREATE POLICY permitted_publication ON weather_publications FOR SELECT TO plantiq_app
          USING (province IN (SELECT province FROM weather_points));
        CREATE POLICY permitted_head ON weather_heads FOR SELECT TO plantiq_app
          USING (province IN (SELECT province FROM weather_points));
        GRANT SELECT ON weather_publications,weather_heads TO plantiq_app;
    """)


def downgrade():
    op.execute("DROP TABLE weather_run_history, weather_heads, weather_publications")

"""Bounded tenant-scoped copies of generated demo archives."""

from alembic import op

revision = "0005"
down_revision = "0004"


def upgrade() -> None:
    op.execute("""
        CREATE TABLE saved_exports (
          tenant_id uuid NOT NULL REFERENCES tenants,
          cache_key text NOT NULL,
          content bytea NOT NULL CHECK (octet_length(content)<=524288),
          saved_at timestamptz NOT NULL DEFAULT clock_timestamp(),
          PRIMARY KEY (tenant_id,cache_key)
        );
        ALTER TABLE saved_exports ENABLE ROW LEVEL SECURITY;
        ALTER TABLE saved_exports FORCE ROW LEVEL SECURITY;
        CREATE POLICY permitted_exports ON saved_exports FOR ALL TO plantiq_app
            USING (tenant_id IN (SELECT id FROM tenants)
              AND EXISTS (SELECT 1 FROM memberships m WHERE m.tenant_id=saved_exports.tenant_id
                AND m.role IN ('admin','analyst')));
        GRANT SELECT, INSERT, DELETE ON saved_exports TO plantiq_app;
    """)


def downgrade() -> None:
    op.execute("DROP TABLE saved_exports")

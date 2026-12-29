"""Identity, tenant-scoped workspaces and append-only audit events."""

from alembic import op

revision = "0001"
down_revision = None


def upgrade() -> None:
    op.execute("""
        CREATE EXTENSION IF NOT EXISTS postgis;
        CREATE TABLE accounts (
            id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
            email text NOT NULL UNIQUE CHECK (email = lower(email)),
            password_hash text NOT NULL,
            active boolean NOT NULL DEFAULT true
        );
        CREATE TABLE sessions (
            digest text PRIMARY KEY,
            actor_id uuid NOT NULL REFERENCES accounts,
            expires_at timestamptz NOT NULL
        );
        CREATE INDEX sessions_actor ON sessions(actor_id);
        CREATE TABLE tenants (
            id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
            name text NOT NULL UNIQUE,
            center geometry(Point,4326) NOT NULL
        );
        CREATE TABLE memberships (
            actor_id uuid NOT NULL REFERENCES accounts,
            tenant_id uuid NOT NULL REFERENCES tenants,
            role text NOT NULL CHECK (role IN ('admin','auditor','analyst')),
            PRIMARY KEY(actor_id, tenant_id)
        );
        CREATE TABLE audit_events (
            id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
            happened_at timestamptz NOT NULL DEFAULT clock_timestamp(),
            request_id uuid NOT NULL,
            actor_id uuid REFERENCES accounts,
            tenant_id uuid REFERENCES tenants,
            actor_role text,
            action text NOT NULL,
            allowed boolean NOT NULL
        );
        CREATE INDEX events_by_tenant ON audit_events(tenant_id,id DESC);
        CREATE TABLE rate_windows (
            bucket text PRIMARY KEY,
            starts_at timestamptz NOT NULL,
            hits int NOT NULL
        );

        GRANT SELECT ON accounts, tenants, memberships TO plantiq_app;
        GRANT SELECT, INSERT, DELETE ON sessions TO plantiq_app;
        GRANT SELECT, INSERT, UPDATE, DELETE ON rate_windows TO plantiq_app;
        GRANT SELECT, INSERT ON audit_events TO plantiq_app;

        ALTER TABLE memberships ENABLE ROW LEVEL SECURITY;
        ALTER TABLE memberships FORCE ROW LEVEL SECURITY;
        CREATE POLICY own_memberships ON memberships FOR SELECT TO plantiq_app
            USING (actor_id = nullif(current_setting('plantiq.actor', true),'')::uuid);
        CREATE FUNCTION workspace_members() RETURNS TABLE(email text, role text)
        LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog
        AS $$
          SELECT a.email, m.role FROM public.memberships m
          JOIN public.accounts a ON a.id=m.actor_id
          WHERE m.tenant_id=nullif(current_setting('plantiq.tenant',true),'')::uuid
            AND EXISTS (SELECT 1 FROM public.memberships auth
                        WHERE auth.actor_id=nullif(current_setting('plantiq.actor',true),'')::uuid
                        AND auth.tenant_id=m.tenant_id AND auth.role='admin')
        $$;
        REVOKE ALL ON FUNCTION workspace_members() FROM PUBLIC;
        GRANT EXECUTE ON FUNCTION workspace_members() TO plantiq_app;
        ALTER TABLE tenants ENABLE ROW LEVEL SECURITY;
        ALTER TABLE tenants FORCE ROW LEVEL SECURITY;
        CREATE POLICY visible_workspace ON tenants FOR SELECT TO plantiq_app
            USING (id = nullif(current_setting('plantiq.tenant', true),'')::uuid
                   AND EXISTS (SELECT 1 FROM memberships WHERE tenant_id = tenants.id));
        ALTER TABLE audit_events ENABLE ROW LEVEL SECURITY;
        ALTER TABLE audit_events FORCE ROW LEVEL SECURITY;
        CREATE POLICY append_event ON audit_events FOR INSERT TO plantiq_app WITH CHECK (true);
        CREATE POLICY inspect_events ON audit_events FOR SELECT TO plantiq_app
            USING (tenant_id = nullif(current_setting('plantiq.tenant', true),'')::uuid
                AND EXISTS (SELECT 1 FROM memberships m WHERE m.tenant_id = audit_events.tenant_id
                            AND m.role IN ('admin','auditor')));
    """)


def downgrade() -> None:
    # PostGIS can also be used by the database owner outside this application.
    op.execute("DROP FUNCTION workspace_members()")
    op.execute("DROP TABLE audit_events, memberships, tenants, sessions, rate_windows, accounts")

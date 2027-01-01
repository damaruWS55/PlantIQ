"""Tenant-scoped weather references, candidate sites and immutable evidence."""

from alembic import op

revision = "0004"
down_revision = "0003"


def upgrade() -> None:
    op.execute("""
    CREATE TABLE weather_points (
        tenant_id uuid NOT NULL REFERENCES tenants,
        province text NOT NULL CHECK (province ~ '^[0-9]{2}$'),
        priority smallint NOT NULL,
        PRIMARY KEY (tenant_id, province),
        UNIQUE (tenant_id, priority)
    );
    CREATE TABLE candidate_sites (
        tenant_id uuid NOT NULL,
        id uuid NOT NULL DEFAULT gen_random_uuid(),
        code text NOT NULL CHECK (code ~ '^[A-Z0-9][A-Z0-9-]{1,31}$'),
        province text NOT NULL,
        entered_by uuid REFERENCES accounts,
        created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
        PRIMARY KEY (tenant_id,id),
        UNIQUE (tenant_id,code),
        FOREIGN KEY (tenant_id,province) REFERENCES weather_points
    );
    CREATE TABLE site_reviewers (
        tenant_id uuid NOT NULL,
        actor_id uuid NOT NULL,
        designation text NOT NULL CHECK (designation IN ('owner','science_lead')),
        PRIMARY KEY (tenant_id,actor_id),
        UNIQUE (tenant_id,designation),
        FOREIGN KEY (actor_id,tenant_id) REFERENCES memberships ON DELETE CASCADE
    );
    CREATE TABLE site_observations (
        tenant_id uuid NOT NULL,
        site_id uuid NOT NULL,
        id bigint GENERATED ALWAYS AS IDENTITY,
        attribute text NOT NULL CHECK (attribute IN ('elevation_m','slope_pct','cover',
            'soil_type','soil_ph','drainage','road_distance_m','water_distance_m')),
        observed_on date NOT NULL,
        value text NOT NULL CHECK(length(btrim(value)) BETWEEN 1 AND 80),
        source text NOT NULL CHECK(length(btrim(source)) BETWEEN 1 AND 120),
        origin text NOT NULL DEFAULT 'synthetic' CHECK(origin='synthetic'),
        entered_by uuid REFERENCES accounts,
        entered_at timestamptz NOT NULL DEFAULT clock_timestamp(),
        PRIMARY KEY (tenant_id,site_id,id),
        UNIQUE (tenant_id,site_id,attribute,observed_on,source),
        FOREIGN KEY (tenant_id,site_id) REFERENCES candidate_sites
    );
    CREATE TABLE site_decisions (
        tenant_id uuid NOT NULL,
        site_id uuid NOT NULL,
        revision bigint NOT NULL,
        chosen bigint NOT NULL,
        reviewer uuid NOT NULL REFERENCES accounts,
        reason text NOT NULL CHECK (length(btrim(reason)) BETWEEN 1 AND 500),
        decided_at timestamptz NOT NULL DEFAULT clock_timestamp(),
        PRIMARY KEY (tenant_id,site_id,revision),
        FOREIGN KEY (tenant_id,site_id,revision) REFERENCES site_observations,
        FOREIGN KEY (tenant_id,site_id,chosen) REFERENCES site_observations
    );
    """)
    for table in (
        "weather_points",
        "candidate_sites",
        "site_reviewers",
        "site_observations",
        "site_decisions",
    ):
        op.execute(f"""
            ALTER TABLE {table} ENABLE ROW LEVEL SECURITY;
            ALTER TABLE {table} FORCE ROW LEVEL SECURITY;
            GRANT SELECT ON {table} TO plantiq_app;
            CREATE POLICY read_scoped ON {table} FOR SELECT TO plantiq_app
              USING (tenant_id IN (SELECT id FROM tenants));
        """)
    for table in ("candidate_sites", "site_observations"):
        op.execute(f"""
            GRANT INSERT ON {table} TO plantiq_app;
            CREATE POLICY add_scoped ON {table} FOR INSERT TO plantiq_app WITH CHECK (
                tenant_id IN (SELECT id FROM tenants)
                AND EXISTS (SELECT 1 FROM memberships m WHERE m.tenant_id={table}.tenant_id
                  AND m.actor_id={table}.entered_by AND m.role IN ('admin','analyst'))
            );
        """)
    op.execute("""
        GRANT INSERT ON site_decisions TO plantiq_app;
        CREATE POLICY decide_scoped ON site_decisions FOR INSERT TO plantiq_app WITH CHECK (
            tenant_id IN (SELECT id FROM tenants)
            AND EXISTS (SELECT 1 FROM site_reviewers r JOIN memberships m USING (tenant_id,actor_id)
                WHERE r.actor_id=reviewer AND r.tenant_id=site_decisions.tenant_id
                AND m.role IN ('admin','analyst'))
            AND EXISTS (
                SELECT 1 FROM site_observations o
                WHERE o.site_id=site_decisions.site_id AND o.id=site_decisions.chosen
                AND o.tenant_id=site_decisions.tenant_id
                AND (SELECT max(v.id)=site_decisions.revision
                     AND count(DISTINCT v.value)>1
                     AND bool_and(v.entered_by IS DISTINCT FROM site_decisions.reviewer)
                     FROM site_observations v
                     WHERE (v.tenant_id,v.site_id,v.attribute,v.observed_on)=
                           (o.tenant_id,o.site_id,o.attribute,o.observed_on))
            )
        );
    """)


def downgrade() -> None:
    op.execute("""
        DROP TABLE site_decisions, site_observations, site_reviewers,
            candidate_sites, weather_points
    """)

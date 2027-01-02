"""Keep scene history tied to an immutable boundary revision and a scoped publisher."""

from alembic import op

revision = "0009"
down_revision = "0008"


def upgrade() -> None:
    op.execute("""
    CREATE TABLE gis_publishers (
        principal name NOT NULL CHECK (principal <> 'plantiq_app'),
        tenant_id uuid NOT NULL REFERENCES tenants,
        PRIMARY KEY (principal,tenant_id)
    );
    ALTER TABLE gis_publishers ENABLE ROW LEVEL SECURITY;
    ALTER TABLE gis_publishers FORCE ROW LEVEL SECURITY;
    CREATE POLICY own_publications ON gis_publishers FOR SELECT USING (principal=current_user);

    CREATE TABLE gis_imagery_checks (
        tenant_id uuid NOT NULL REFERENCES tenants,
        checked_at timestamptz NOT NULL DEFAULT now(),
        status text NOT NULL CHECK (status IN ('ready','warning','limit','unknown','failed')),
        PRIMARY KEY (tenant_id)
    );
    CREATE TABLE gis_scenes (
        tenant_id uuid NOT NULL,
        feature_id uuid NOT NULL,
        revision bigint NOT NULL,
        scene text NOT NULL CHECK (scene ~ '^[A-Za-z0-9_-]{1,160}$'),
        source text NOT NULL CHECK (source IN ('sentinel-2-l2a','landsat-c2-l2')),
        platform text NOT NULL,
        captured timestamptz NOT NULL,
        resolution smallint NOT NULL CHECK(resolution IN (10,30)),
        coverage double precision NOT NULL CHECK (coverage BETWEEN 0 AND 1),
        means jsonb,
        preview jsonb CHECK (pg_column_size(preview) <= 524288),
        recorded_at timestamptz NOT NULL DEFAULT now(),
        PRIMARY KEY (tenant_id,feature_id,revision,scene),
        FOREIGN KEY (tenant_id,feature_id,revision) REFERENCES gis_revisions,
        CHECK ((coverage>=0.8)=(means IS NOT NULL)),
        CHECK (means IS NULL OR (jsonb_typeof(means)='object'
               AND means ?& ARRAY['NDVI','EVI','NDMI','NDWI']))
    );
    CREATE INDEX gis_scene_dates ON gis_scenes(tenant_id,feature_id,revision,captured DESC);
    """)
    for table in ("gis_scenes", "gis_imagery_checks"):
        op.execute(f"""
            ALTER TABLE {table} ENABLE ROW LEVEL SECURITY;
            ALTER TABLE {table} FORCE ROW LEVEL SECURITY;
            GRANT SELECT ON {table} TO plantiq_app;
            CREATE POLICY scene_read ON {table} FOR SELECT TO plantiq_app
                USING (tenant_id IN (SELECT id FROM tenants));
        """)
    # The optional worker gets explicit grants only when an operator provisions it.
    # A publisher-specific policy avoids granting the API any access to the registry.
    op.execute("""
        CREATE FUNCTION public.imagery_publisher(workspace uuid) RETURNS boolean
        LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, pg_temp AS $$
            SELECT EXISTS (SELECT 1 FROM public.gis_publishers
              WHERE principal=session_user AND tenant_id=workspace)
        $$;
        REVOKE ALL ON FUNCTION public.imagery_publisher(uuid) FROM PUBLIC;
        GRANT EXECUTE ON FUNCTION public.imagery_publisher(uuid) TO plantiq_app;
        CREATE POLICY publish_scenes ON gis_scenes FOR ALL
           USING (public.imagery_publisher(tenant_id));
        CREATE POLICY publish_checks ON gis_imagery_checks FOR ALL
           USING (public.imagery_publisher(tenant_id));
        CREATE POLICY publisher_shapes ON gis_revisions FOR SELECT
           USING (public.imagery_publisher(tenant_id) AND
            (state='approved' OR (state='submitted' AND origin='synthetic')));
        CREATE POLICY publisher_blocks ON gis_features FOR SELECT
           USING (kind='block' AND public.imagery_publisher(tenant_id));
    """)


def downgrade() -> None:
    op.execute("""
        DROP POLICY publisher_blocks ON gis_features;
        DROP POLICY publisher_shapes ON gis_revisions;
        DROP TABLE gis_scenes, gis_imagery_checks;
        DROP FUNCTION public.imagery_publisher(uuid);
        DROP TABLE gis_publishers;
    """)

"""Versioned estate and block boundaries, isolated by organization."""

from alembic import op

revision = "0007"
down_revision = "0006"


def upgrade() -> None:
    op.execute("""
        CREATE TABLE gis_reviewers (
            tenant_id uuid NOT NULL,
            actor_id uuid NOT NULL,
            designation text NOT NULL CHECK (designation IN ('owner', 'gis_reviewer')),
            PRIMARY KEY (tenant_id, actor_id),
            FOREIGN KEY (actor_id, tenant_id) REFERENCES memberships ON DELETE CASCADE
        );
        ALTER TABLE candidate_sites ADD CONSTRAINT site_province_key
            UNIQUE (tenant_id,id,province);
        CREATE TABLE gis_features (
            tenant_id uuid NOT NULL REFERENCES tenants,
            id uuid NOT NULL DEFAULT gen_random_uuid(),
            kind text NOT NULL CHECK (kind IN ('estate','block')),
            code text NOT NULL CHECK (code ~ '^[A-Z0-9][A-Z0-9-]{1,63}$'),
            province text NOT NULL CHECK (province ~ '^[0-9]{2}$'),
            estate_id uuid,
            parent_kind text GENERATED ALWAYS AS ('estate'::text) STORED,
            site_id uuid,
            PRIMARY KEY (tenant_id,id),
            UNIQUE (tenant_id,kind,code),
            UNIQUE (tenant_id,id,kind,province),
            CHECK ((kind='block') = (estate_id IS NOT NULL)),
            FOREIGN KEY (tenant_id,estate_id,parent_kind,province)
                REFERENCES gis_features(tenant_id,id,kind,province),
            FOREIGN KEY (tenant_id,site_id,province)
                REFERENCES candidate_sites(tenant_id,id,province)
        );
        CREATE INDEX gis_children ON gis_features(tenant_id,estate_id);
        CREATE TABLE gis_revisions (
            tenant_id uuid NOT NULL,
            feature_id uuid NOT NULL,
            id bigint GENERATED ALWAYS AS IDENTITY,
            version integer NOT NULL DEFAULT 1,
            shape geometry(MultiPolygon,4326) NOT NULL,
            area_m2 double precision GENERATED ALWAYS AS (ST_Area(shape::geography)) STORED,
            source text NOT NULL CHECK (length(btrim(source)) BETWEEN 1 AND 200),
            origin text NOT NULL CHECK (origin IN ('synthetic','survey','public')),
            state text NOT NULL DEFAULT 'draft'
                CHECK (state IN ('draft','submitted','approved','rejected')),
            contributors uuid[] NOT NULL,
            edited_at timestamptz NOT NULL DEFAULT clock_timestamp(),
            submitted_by uuid REFERENCES accounts,
            submitted_at timestamptz,
            reviewed_by uuid REFERENCES accounts,
            reviewed_at timestamptz,
            reason text,
            PRIMARY KEY (tenant_id,feature_id,id),
            FOREIGN KEY (tenant_id,feature_id) REFERENCES gis_features,
            CHECK (NOT ST_IsEmpty(shape) AND ST_NPoints(shape) <= 10000
                   AND ST_IsValid(shape) AND area_m2 > 0
                   AND shape @ ST_MakeEnvelope(-180,-90,180,90,4326))
        );
        CREATE UNIQUE INDEX gis_open_revision ON gis_revisions(tenant_id,feature_id)
            WHERE state IN ('draft','submitted');
        CREATE INDEX gis_shapes ON gis_revisions USING gist(shape);
        CREATE INDEX gis_approved ON gis_revisions(tenant_id,feature_id,id DESC)
            WHERE state='approved';
    """)
    for table in ("gis_reviewers", "gis_features", "gis_revisions"):
        op.execute(f"""
            ALTER TABLE {table} ENABLE ROW LEVEL SECURITY;
            ALTER TABLE {table} FORCE ROW LEVEL SECURITY;
            GRANT SELECT ON {table} TO plantiq_app;
            CREATE POLICY scoped_read ON {table} FOR SELECT TO plantiq_app
                USING (tenant_id IN (SELECT id FROM tenants));
        """)
    for table in ("gis_features", "gis_revisions"):
        op.execute(f"""
            CREATE POLICY scoped_write ON {table} FOR ALL TO plantiq_app USING (
                tenant_id IN (SELECT id FROM tenants) AND EXISTS (
                    SELECT 1 FROM memberships m WHERE m.tenant_id={table}.tenant_id
                    AND m.role IN ('admin','analyst')
                )
            );
        """)
    op.execute("""
        GRANT INSERT (tenant_id,kind,code,province,estate_id,site_id)
            ON gis_features TO plantiq_app;
        GRANT INSERT (tenant_id,feature_id,shape,source,origin),
              UPDATE (version,shape,source,origin,state,reason) ON gis_revisions TO plantiq_app;

        CREATE VIEW gis_current WITH (security_invoker=true) AS
            SELECT r.* FROM gis_revisions r
            WHERE r.state='approved' AND NOT EXISTS (
                SELECT 1 FROM gis_revisions newer
                WHERE newer.tenant_id=r.tenant_id AND newer.feature_id=r.feature_id
                  AND newer.state='approved' AND newer.id>r.id
            );
        GRANT SELECT ON gis_current TO plantiq_app;

        CREATE VIEW gis_overlaps WITH (security_invoker=true) AS
            SELECT r.tenant_id, r.feature_id, r.id AS revision_id, c.feature_id AS neighbor_id,
                   ST_Intersection(r.shape,c.shape) AS intersection,
                   ST_Area(ST_Intersection(r.shape,c.shape)::geography) AS area_m2
            FROM gis_revisions r
            JOIN gis_features f ON f.tenant_id=r.tenant_id AND f.id=r.feature_id
            JOIN gis_features sibling ON sibling.tenant_id=f.tenant_id
                AND sibling.estate_id=f.estate_id AND sibling.id<>f.id
            JOIN gis_current c ON c.tenant_id=sibling.tenant_id AND c.feature_id=sibling.id
            WHERE r.state IN ('draft','submitted') AND r.shape && c.shape
                AND ST_Relate(r.shape,c.shape,'2********');
        GRANT SELECT ON gis_overlaps TO plantiq_app;

        CREATE FUNCTION gis_transition() RETURNS trigger LANGUAGE plpgsql AS $$
        DECLARE
            actor uuid := nullif(current_setting('plantiq.actor',true),'')::uuid;
        BEGIN
            IF TG_OP='INSERT' THEN
                NEW.contributors := ARRAY[actor];
                RETURN NEW;
            END IF;
            IF NEW.version <> OLD.version + 1 THEN
                RAISE EXCEPTION 'stale_revision' USING ERRCODE='40001';
            END IF;
            IF OLD.state='draft' AND NEW.state IN ('draft','submitted') THEN
                IF NOT actor = ANY(OLD.contributors) THEN
                    NEW.contributors := array_append(OLD.contributors,actor);
                END IF;
                NEW.edited_at := clock_timestamp();
                NEW.reason := NULL;
                IF NEW.state='submitted' THEN
                    NEW.submitted_by := actor;
                    NEW.submitted_at := NEW.edited_at;
                END IF;
                RETURN NEW;
            END IF;
            IF OLD.state <> 'submitted' OR NEW.state NOT IN ('approved','rejected')
                OR NEW.shape IS DISTINCT FROM OLD.shape
                OR (NEW.source,NEW.origin) IS DISTINCT FROM (OLD.source,OLD.origin)
                OR actor = ANY(OLD.contributors)
                OR NOT EXISTS (SELECT 1 FROM gis_reviewers
                               WHERE tenant_id=NEW.tenant_id AND actor_id=actor) THEN
                RAISE EXCEPTION 'review_denied' USING ERRCODE='42501';
            END IF;
            IF NEW.reason IS NULL OR length(btrim(NEW.reason)) NOT BETWEEN 1 AND 500 THEN
                RAISE EXCEPTION 'review_reason_required' USING ERRCODE='23514';
            END IF;
            NEW.reviewed_by := actor;
            NEW.reviewed_at := clock_timestamp();
            RETURN NEW;
        END $$;
        CREATE TRIGGER gis_lifecycle BEFORE INSERT OR UPDATE ON gis_revisions
            FOR EACH ROW EXECUTE FUNCTION gis_transition();

        CREATE FUNCTION gis_check_approval() RETURNS trigger LANGUAGE plpgsql AS $$
        DECLARE
            parent uuid;
        BEGIN
            SELECT estate_id INTO STRICT parent FROM gis_features
                WHERE tenant_id=NEW.tenant_id AND id=NEW.feature_id;
            -- Serialize approvals per estate. The next statement needs a fresh snapshot.
            IF current_setting('transaction_isolation') <> 'read committed' THEN
                RAISE EXCEPTION 'gis_requires_read_committed';
            END IF;
            PERFORM pg_advisory_xact_lock(hashtextextended(
                coalesce(parent,NEW.feature_id)::text, 7007));
            IF parent IS NULL THEN
                IF EXISTS (
                    SELECT 1 FROM gis_features f JOIN gis_current c
                      ON c.tenant_id=f.tenant_id AND c.feature_id=f.id
                    WHERE f.tenant_id=NEW.tenant_id AND f.estate_id=NEW.feature_id
                      AND NOT ST_CoveredBy(c.shape,NEW.shape)
                ) THEN
                    RAISE EXCEPTION 'estate_excludes_block' USING ERRCODE='23514';
                END IF;
            ELSE
                IF NOT EXISTS (
                    SELECT 1 FROM gis_current WHERE tenant_id=NEW.tenant_id
                      AND feature_id=parent AND ST_CoveredBy(NEW.shape,shape)
                ) THEN
                    RAISE EXCEPTION 'outside_estate' USING ERRCODE='23514';
                END IF;
                IF EXISTS (
                    SELECT 1 FROM gis_features f JOIN gis_current c
                      ON c.tenant_id=f.tenant_id AND c.feature_id=f.id
                    WHERE f.tenant_id=NEW.tenant_id AND f.estate_id=parent
                      AND f.id<>NEW.feature_id AND c.shape && NEW.shape
                      AND ST_Relate(c.shape,NEW.shape,'2********')
                ) THEN
                    RAISE EXCEPTION 'block_overlap' USING ERRCODE='23514';
                END IF;
            END IF;
            RETURN NULL;
        END $$;
        CREATE TRIGGER gis_approval AFTER UPDATE ON gis_revisions
            FOR EACH ROW WHEN (NEW.state='approved') EXECUTE FUNCTION gis_check_approval();
    """)


def downgrade() -> None:
    op.execute("""
        DROP VIEW gis_overlaps, gis_current;
        DROP TABLE gis_revisions, gis_features, gis_reviewers;
        ALTER TABLE candidate_sites DROP CONSTRAINT site_province_key;
        DROP FUNCTION gis_check_approval(), gis_transition();
    """)

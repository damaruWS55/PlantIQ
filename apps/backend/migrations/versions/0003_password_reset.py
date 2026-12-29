"""Enable one-time recovery for active local passwords only."""

from alembic import op

revision = "0003"
down_revision = "0002"


def upgrade() -> None:
    op.execute("""
        CREATE TABLE password_resets (
            actor_id uuid PRIMARY KEY REFERENCES accounts ON DELETE CASCADE,
            code_hash text NOT NULL,
            expires_at timestamptz NOT NULL,
            attempts integer NOT NULL DEFAULT 0 CHECK (attempts BETWEEN 0 AND 5)
        );
        GRANT SELECT, INSERT, UPDATE, DELETE ON password_resets TO plantiq_app;

        CREATE FUNCTION reset_local_password(actor uuid, challenge text, replacement text)
        RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER
        SET search_path = pg_catalog, pg_temp AS $$
        BEGIN
            DELETE FROM public.password_resets
            WHERE actor_id = actor AND code_hash = challenge
              AND expires_at > clock_timestamp() AND attempts < 5;
            IF NOT FOUND THEN RETURN false; END IF;

            UPDATE public.accounts SET password_hash = replacement
            WHERE id = actor AND active AND password_hash IS NOT NULL
              AND google_subject IS NULL;
            IF NOT FOUND THEN RETURN false; END IF;
            DELETE FROM public.sessions WHERE actor_id = actor;
            RETURN true;
        END $$;
        REVOKE ALL ON FUNCTION reset_local_password(uuid,text,text) FROM PUBLIC;
        GRANT EXECUTE ON FUNCTION reset_local_password(uuid,text,text) TO plantiq_app;
    """)


def downgrade() -> None:
    op.execute("""
        DROP FUNCTION reset_local_password(uuid,text,text);
        DROP TABLE password_resets;
    """)

"""Allow an active workspace admin to grant read-only access to a Gmail identity."""

from alembic import op

revision = "0008"
down_revision = "0007"


def upgrade() -> None:
    op.execute("""
        CREATE FUNCTION public.add_gmail_auditor(address text) RETURNS boolean
        LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, pg_temp
        AS $$
        DECLARE
            workspace uuid := nullif(current_setting('plantiq.tenant', true),'')::uuid;
            caller uuid := nullif(current_setting('plantiq.actor', true),'')::uuid;
            recipient uuid;
        BEGIN
            IF address IS NULL OR length(address) > 254
                OR address !~ '^[a-z0-9]+([.][a-z0-9]+)*@gmail[.]com$' THEN
                RETURN false;
            END IF;
            PERFORM 1 FROM public.memberships m JOIN public.accounts a ON a.id=m.actor_id
            WHERE m.actor_id=caller AND m.tenant_id=workspace AND m.role='admin' AND a.active
            FOR SHARE OF m,a;
            IF NOT FOUND THEN RETURN false; END IF;

            INSERT INTO public.accounts(email) VALUES (address) ON CONFLICT (email) DO NOTHING;
            SELECT id INTO recipient FROM public.accounts
            WHERE email=address AND active AND password_hash IS NULL FOR SHARE;
            IF NOT FOUND THEN RETURN false; END IF;
            INSERT INTO public.memberships(actor_id,tenant_id,role)
            VALUES (recipient,workspace,'auditor') ON CONFLICT DO NOTHING;
            RETURN FOUND;
        END
        $$;
        REVOKE ALL ON FUNCTION public.add_gmail_auditor(text) FROM PUBLIC;
        GRANT EXECUTE ON FUNCTION public.add_gmail_auditor(text) TO plantiq_app;
    """)


def downgrade() -> None:
    op.execute("DROP FUNCTION public.add_gmail_auditor(text)")

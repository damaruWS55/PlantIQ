"""Allow explicit Google-only invitations and one-time browser challenges."""

from alembic import op

revision = "0002"
down_revision = "0001"


def upgrade() -> None:
    op.execute("""
        ALTER TABLE accounts ALTER COLUMN password_hash DROP NOT NULL;
        ALTER TABLE accounts ADD COLUMN google_subject text UNIQUE,
          ADD CONSTRAINT separate_logins CHECK (password_hash IS NULL OR google_subject IS NULL);
        GRANT UPDATE (google_subject) ON accounts TO plantiq_app;
        CREATE TABLE google_challenges (
            digest text PRIMARY KEY,
            expires_at timestamptz NOT NULL
        );
        GRANT SELECT, INSERT, DELETE ON google_challenges TO plantiq_app;
    """)


def downgrade() -> None:
    # Refuse to orphan invited accounts. An operator must archive them before downgrade.
    op.execute("""
        ALTER TABLE accounts ALTER COLUMN password_hash SET NOT NULL;
        ALTER TABLE accounts DROP COLUMN google_subject;
        DROP TABLE google_challenges;
    """)

"""Google Identity Services verification and explicit demo enrollment."""

import os
import re
from pathlib import Path
from secrets import compare_digest
from typing import Any
from uuid import UUID

from google.auth import exceptions as auth_errors
from google.auth.transport.requests import Request as GoogleRequest
from google.oauth2 import id_token
from sqlalchemy import Connection, create_engine, text

CLIENT_ID = re.compile(r"[0-9]+-[a-zA-Z0-9_-]+\.apps\.googleusercontent\.com")


class VerificationUnavailable(Exception):
    """The Google signing keys could not be retrieved."""


def verified_claims(credential: str, audience: str) -> dict[str, Any]:
    # This transport only fetches Google's public signing certificates.
    transport = GoogleRequest()

    def bounded_request(url: str, method: str = "GET") -> Any:
        return transport(url, method=method, timeout=8)

    try:
        return dict(id_token.verify_oauth2_token(credential, bounded_request, audience))  # type: ignore[no-untyped-call]
    except auth_errors.TransportError as exc:
        raise VerificationUnavailable from exc
    except (auth_errors.GoogleAuthError, ValueError, TypeError, KeyError):
        return {}


def google_actor(db: Connection, claims: dict[str, Any], nonce: str) -> UUID | None:
    subject = claims.get("sub")
    email = claims.get("email")
    if (
        not isinstance(subject, str)
        or not 0 < len(subject) <= 255
        or not isinstance(email, str)
        or claims.get("email_verified") is not True
        or not compare_digest(str(claims.get("nonce", "")).encode(), nonce.encode())
    ):
        return None
    email = email.lower()
    # Google must control the mailbox at invitation acceptance.
    if not email.endswith("@gmail.com") and not claims.get("hd"):
        return None
    # Never link a password login by matching email. Pin the first approved identity
    # and require that same subject and address for subsequent logins.
    row = db.execute(
        text("""
        UPDATE accounts SET google_subject=:sub
        WHERE active AND email=:email AND password_hash IS NULL
          AND (google_subject IS NULL OR google_subject=:sub)
          AND NOT EXISTS (SELECT 1 FROM accounts WHERE google_subject=:sub AND email<>:email)
        RETURNING id
    """),
        {"email": email, "sub": subject},
    ).one_or_none()
    return row.id if row else None


def invite_demo(db: Connection, email: str) -> None:
    if not re.fullmatch(r"[^@\s]+@[^@\s]+\.[^@\s]+", email) or len(email) > 254:
        raise ValueError("Enter the exact Google Account email address.")
    actor = db.execute(
        text("""
        INSERT INTO accounts(email) VALUES (:email) ON CONFLICT DO NOTHING RETURNING id
    """),
        {"email": email},
    ).scalar_one_or_none()
    if actor is None:
        existing = db.execute(
            text("""
            SELECT id FROM accounts WHERE email=:email AND active AND password_hash IS NULL
        """),
            {"email": email},
        ).scalar_one_or_none()
        if existing is None:
            raise ValueError("Cannot replace an existing password or disabled account.")
        # A configuration rerun must not restore revoked access.
        return
    tenants = (
        db.execute(
            text("""
        SELECT id FROM tenants WHERE name IN ('Lampung','Bengkulu')
    """)
        )
        .scalars()
        .all()
    )
    if len(tenants) != 2:
        raise ValueError("Expected the two synthetic pilot workspaces.")
    for tenant in tenants:
        db.execute(
            text("""
            INSERT INTO memberships (actor_id,tenant_id,role) VALUES (:id,:tenant,'analyst')
        """),
            {"id": actor, "tenant": tenant},
        )


def setup() -> None:
    engine = create_engine(os.environ["MIGRATION_URL"], hide_parameters=True)
    if engine.url.host not in {"localhost", "127.0.0.1"} or engine.url.database not in {
        "plantiq",
        "plantiq_demo",
    }:
        raise SystemExit("Use only the local demo database.")
    client_id = input("Google Web client ID (public): ").strip()
    if not CLIENT_ID.fullmatch(client_id):
        raise SystemExit("Expected a Web client ID ending in .apps.googleusercontent.com")
    email = input("Google email to invite as analyst in both demo workspaces: ").strip().lower()
    try:
        with engine.begin() as db:
            invite_demo(db, email)
    except ValueError as exc:
        raise SystemExit(str(exc)) from exc
    path = Path(os.environ["PLANTIQ_GOOGLE_CLIENT_FILE"])
    temporary = path.with_suffix(".tmp")
    temporary.write_text(client_id, encoding="ascii")
    temporary.replace(path)
    print("Google sign-in configured. Reload the PlantIQ login page.")


if __name__ == "__main__":
    setup()

from dataclasses import dataclass
from hashlib import sha256
from typing import Literal
from uuid import UUID

from argon2 import PasswordHasher
from argon2.exceptions import VerifyMismatchError
from sqlalchemy import Connection, text

Role = Literal["admin", "auditor", "analyst"]
PERMISSIONS: dict[Role, tuple[str, ...]] = {
    "admin": (
        "workspace",
        "audit",
        "members",
        "weatherSummary",
        "weatherData",
        "weatherExport",
        "sites",
        "siteWrite",
        "siteExport",
        "gis",
        "gisWrite",
    ),
    "auditor": ("workspace", "audit", "weatherSummary", "sites", "gis"),
    "analyst": (
        "workspace",
        "weatherSummary",
        "weatherData",
        "weatherExport",
        "sites",
        "siteWrite",
        "siteExport",
        "gis",
        "gisWrite",
    ),
}

passwords = PasswordHasher(memory_cost=32768, time_cost=3, parallelism=1)
_dummy = passwords.hash("invalid-account")


def digest(value: str) -> str:
    return sha256(value.encode()).hexdigest()


@dataclass
class Actor:
    id: UUID
    email: str


def authenticate(db: Connection, email: str, password: str) -> UUID | None:
    row = db.execute(
        text("SELECT * FROM accounts WHERE email=:email FOR SHARE"), {"email": email}
    ).one_or_none()
    try:
        passwords.verify(row.password_hash if row and row.password_hash else _dummy, password)
    except VerifyMismatchError:
        return None
    return row.id if row and row.active and row.password_hash else None


def throttle(db: Connection, key: str, maximum: int, seconds: int = 60) -> bool:
    # Each source has one rolling fixed window, shared by all API workers.
    count = db.execute(
        text("""
        INSERT INTO rate_windows VALUES (:key, now(), 1)
        ON CONFLICT (bucket) DO UPDATE SET
          hits = CASE WHEN rate_windows.starts_at <= now()-make_interval(secs => :seconds)
                      THEN 1 ELSE rate_windows.hits + 1 END,
          starts_at = CASE WHEN rate_windows.starts_at <= now()-make_interval(secs => :seconds)
                           THEN now() ELSE rate_windows.starts_at END
        RETURNING hits
    """),
        {"key": digest(key), "seconds": seconds},
    ).scalar_one()
    return bool(count > maximum)


def identify(db: Connection, token: str) -> Actor | None:
    if not token:
        return None
    row = db.execute(
        text("""
        SELECT a.id, a.email FROM accounts a JOIN sessions s ON s.actor_id=a.id
        WHERE s.digest=:digest AND s.expires_at>now() AND a.active
    """),
        {"digest": digest(token)},
    ).one_or_none()
    if not row:
        return None
    db.execute(text("SELECT set_config('plantiq.actor',:actor,true)"), {"actor": str(row.id)})
    return Actor(row.id, row.email)


def scope(db: Connection, tenant_id: UUID) -> Role | None:
    db.execute(text("SELECT set_config('plantiq.tenant',:tenant,true)"), {"tenant": str(tenant_id)})
    role: Role | None = db.execute(
        text("SELECT role FROM memberships WHERE tenant_id=:tenant"), {"tenant": tenant_id}
    ).scalar_one_or_none()
    return role


def audit(
    db: Connection,
    action: str,
    allowed: bool,
    actor: UUID | None = None,
    tenant: UUID | None = None,
    role: Role | None = None,
) -> None:
    db.execute(
        text("""
        INSERT INTO audit_events(request_id, actor_id, tenant_id, actor_role, action, allowed)
        VALUES (gen_random_uuid(), :actor, :tenant, :role, :action, :allowed)
    """),
        dict(actor=actor, tenant=tenant, role=role, action=action, allowed=allowed),
    )

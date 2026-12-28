"""Email challenges for local credentials. No fallback to console delivery."""

import json
import logging
import secrets
import smtplib
import ssl
from email.message import EmailMessage
from pathlib import Path
from typing import Literal

from argon2.exceptions import VerifyMismatchError
from pydantic import BaseModel, ConfigDict, Field, SecretStr
from sqlalchemy import Connection, Engine, text

from plantiq.access import audit, passwords
from plantiq.config import Settings

CATALOGS = Path(__file__).resolve().parents[4] / "locales"
DUMMY = passwords.hash(secrets.token_urlsafe())


class Email(BaseModel):
    model_config = ConfigDict(extra="forbid")
    email: str = Field(min_length=3, max_length=254, pattern=r"^[^@\s,;<>]+@[^@\s,;<>]+$")


class RequestCode(Email):
    locale: Literal["id-ID", "en-US", "zh-CN"]


class Reset(Email):
    code: SecretStr = Field(min_length=8, max_length=8)
    password: SecretStr = Field(min_length=12, max_length=256)


def enabled(cfg: Settings) -> bool:
    return bool(cfg.gmail_sender and cfg.gmail_app_password)


def send_code(pool: Engine, cfg: Settings, body: RequestCode) -> None:
    # Lookup and delivery happen after the generic response, including for unknown users.
    if not cfg.gmail_sender or not cfg.gmail_app_password:
        return
    email = body.email.lower()
    if email.endswith(".test"):
        return
    with pool.begin() as db:
        actor = db.execute(
            text("""
                SELECT id FROM accounts WHERE email=:email AND active
                AND password_hash IS NOT NULL AND google_subject IS NULL
            """),
            {"email": email},
        ).scalar_one_or_none()
        if not actor:
            return
        code = f"{secrets.randbelow(100_000_000):08d}"
        hashed = passwords.hash(code)
        db.execute(text("DELETE FROM password_resets WHERE expires_at <= now()"))
        db.execute(
            text("""
            INSERT INTO password_resets(actor_id,code_hash,expires_at)
            VALUES (:actor,:hashed,now()+interval '10 minutes')
            ON CONFLICT(actor_id) DO UPDATE SET code_hash=excluded.code_hash,
                expires_at=excluded.expires_at, attempts=0
        """),
            {"actor": actor, "hashed": hashed},
        )

    try:
        catalog = json.loads((CATALOGS / f"{body.locale}.json").read_text(encoding="utf-8"))
        message = EmailMessage()
        message["From"] = cfg.gmail_sender
        message["To"] = email
        message["Subject"] = catalog["resetSubject"]
        message.set_content(catalog["resetBody"].format(code=code))
        with smtplib.SMTP_SSL(
            "smtp.gmail.com", 465, timeout=12, context=ssl.create_default_context()
        ) as smtp:
            smtp.login(cfg.gmail_sender, cfg.gmail_app_password.get_secret_value())
            smtp.send_message(message, from_addr=cfg.gmail_sender, to_addrs=[email])
    except (OSError, ValueError, KeyError, smtplib.SMTPException):
        logging.getLogger(__name__).warning("Password recovery email delivery failed")
        with pool.begin() as db:
            db.execute(
                text("""
                DELETE FROM password_resets WHERE actor_id=:actor AND code_hash=:hashed
            """),
                {"actor": actor, "hashed": hashed},
            )
            audit(db, "recoveryMail", False, actor)


def redeem(db: Connection, body: Reset) -> bool:
    row = db.execute(
        text("""
        SELECT r.actor_id, r.code_hash FROM password_resets r
        JOIN accounts a ON a.id=r.actor_id
        WHERE a.email=:email AND a.active AND a.password_hash IS NOT NULL
          AND a.google_subject IS NULL AND r.attempts < 5 AND r.expires_at > now()
        FOR UPDATE OF r
    """),
        {"email": body.email.lower()},
    ).one_or_none()
    if not row:
        try:
            passwords.verify(DUMMY, body.code.get_secret_value())
        except VerifyMismatchError:
            pass
        return False
    try:
        passwords.verify(row.code_hash, body.code.get_secret_value())
    except VerifyMismatchError:
        db.execute(
            text("""
            UPDATE password_resets SET attempts=attempts+1 WHERE actor_id=:actor
        """),
            {"actor": row.actor_id},
        )
        return False
    return bool(
        db.execute(
            text("SELECT reset_local_password(:actor,:hashed,:replacement)"),
            {
                "actor": row.actor_id,
                "hashed": row.code_hash,
                "replacement": passwords.hash(body.password.get_secret_value()),
            },
        ).scalar_one()
    )

import os
import re
import secrets
from unittest.mock import MagicMock
from uuid import uuid4

import pytest
from alembic import command
from alembic.config import Config
from fastapi.testclient import TestClient
from pydantic import SecretStr
from sqlalchemy import create_engine, text
from sqlalchemy.exc import ProgrammingError

from plantiq import google_login, recovery
from plantiq.access import passwords
from plantiq.api import create_app
from plantiq.config import Settings
from plantiq.demo import seed

URL = "http://127.0.0.1:3100"
HEADERS = {"Origin": URL, "X-PlantIQ": "1"}
PASSWORD = secrets.token_urlsafe(24)


@pytest.fixture(scope="module")
def databases():
    admin = create_engine(os.environ["MIGRATION_URL"])
    runtime = create_engine(os.environ["PLANTIQ_DATABASE_URL"], pool_size=1, max_overflow=0)
    for engine in (admin, runtime):
        if engine.url.database != "plantiq_test" or engine.url.host not in (
            "127.0.0.1",
            "localhost",
        ):
            pytest.fail("Refusing to use a non-test database")
    with admin.connect() as db:
        if db.execute(text("SELECT to_regclass('public.accounts')")).scalar():
            pytest.fail("Test database must be empty")
    config = Config("alembic.ini")
    command.upgrade(config, "head")
    command.downgrade(config, "base")
    command.upgrade(config, "head")
    try:
        with admin.begin() as db:
            seed(db, PASSWORD)
            ids = {r.name: str(r.id) for r in db.execute(text("SELECT id,name FROM tenants"))}
        yield admin, runtime, ids
    finally:
        runtime.dispose()
        # Revision 0001 cannot represent Google-only identities. Clear the isolated
        # synthetic fixtures before exercising its protective downgrade.
        with admin.begin() as db:
            db.execute(
                text("TRUNCATE audit_events, sessions, memberships, password_resets, accounts")
            )
        command.downgrade(config, "base")
        admin.dispose()


@pytest.fixture
def client(databases):
    admin, runtime, _ = databases
    with admin.begin() as db:
        db.execute(text("TRUNCATE rate_windows, sessions, audit_events, password_resets"))
    cfg = Settings(
        database_url=SecretStr(os.environ["PLANTIQ_DATABASE_URL"]),
        origin=URL,
        gmail_sender=None,
        gmail_app_password=None,
    )
    with TestClient(create_app(cfg, runtime)) as c:
        yield c


def login(client, user="admin", password=PASSWORD, headers=HEADERS):
    return client.post(
        "/api/login", json={"email": user + "@example.test", "password": password}, headers=headers
    )


@pytest.mark.parametrize(
    ("user", "region", "permitted"),
    [
        ("admin", "Lampung", {"workspace", "members", "audit"}),
        ("admin", "Bengkulu", {"workspace"}),
        ("audit", "Lampung", {"workspace", "audit"}),
        ("audit", "Bengkulu", set()),
        ("analyst", "Bengkulu", {"workspace"}),
        ("analyst", "Lampung", set()),
    ],
)
def test_matrix(databases, client, user, region, permitted):
    admin, runtime, ids = databases
    assert login(client, user).status_code == 200
    for action in ["workspace", "members", "audit", "unknown"]:
        result = client.get(f"/api/tenants/{ids[region]}/{action}")
        assert result.status_code == (200 if action in permitted else 403)
        if result.is_success and action == "workspace":
            assert result.json()["name"] == region
            if region == "Lampung":
                assert result.json()["longitude"] == 105.25
                assert result.json()["latitude"] == -5.43
        if result.is_success and action == "members":
            assert {row["email"] for row in result.json()} == {
                "admin@example.test",
                "audit@example.test",
            }
        if result.is_success and action == "audit":
            assert result.json()[0]["action"] == "audit"
    with runtime.begin() as db:
        for table in ("tenants", "memberships", "audit_events"):
            assert db.execute(text(f"SELECT count(*) FROM {table}")).scalar() == 0
    with admin.begin() as db:
        assert db.execute(
            text("SELECT count(*) FROM audit_events WHERE NOT allowed")
        ).scalar() == 4 - len(permitted)


def test_csrf_rotation_logout(client):
    assert login(client, headers={}).status_code == 403
    assert login(client, headers={**HEADERS, "Origin": "https://example.org"}).status_code == 403
    response = login(client)
    assert "httponly" in response.headers["set-cookie"].lower()
    assert "samesite=strict" in response.headers["set-cookie"].lower()
    old = client.cookies["plantiq_local"]
    login(client)
    current = client.cookies["plantiq_local"]
    assert old != current
    assert client.get("/api/session", headers={"cookie": f"plantiq_local={old}"}).status_code == 401
    session = client.get("/api/session").json()
    assert len(session["tenants"]) == 2
    assert client.post("/api/logout", headers=HEADERS).status_code == 403
    assert (
        client.post("/api/logout", headers={**HEADERS, "X-CSRF-Token": session["csrf"]}).status_code
        == 200
    )
    assert (
        client.get("/api/session", headers={"cookie": f"plantiq_local={current}"}).status_code
        == 401
    )


def test_limit_and_validation(client):
    assert client.get(f"/api/tenants/{uuid4()}/workspace").status_code == 401
    invalid = client.post(
        "/api/login", json={"email": "bad", "password": PASSWORD}, headers=HEADERS
    )
    assert invalid.status_code == 422 and PASSWORD not in invalid.text
    for _ in range(5):
        assert login(client, password="invalid").status_code == 401
    assert login(client).status_code == 429


def test_expiry_and_disablement(databases, client):
    admin, _, _ = databases
    login(client)
    with admin.begin() as db:
        db.execute(text("UPDATE sessions SET expires_at=now()"))
    assert client.get("/api/session").status_code == 401
    login(client)
    with admin.begin() as db:
        db.execute(text("UPDATE accounts SET active=false"))
    try:
        assert client.get("/api/session").status_code == 401
        assert login(client).status_code == 401
    finally:
        with admin.begin() as db:
            db.execute(text("UPDATE accounts SET active=true"))


def test_database_scope_and_audit_immutability(databases, client):
    admin, runtime, ids = databases
    assert login(client, "analyst").is_success
    with admin.connect() as db:
        actor = db.execute(
            text("SELECT id FROM accounts WHERE email='analyst@example.test'")
        ).scalar_one()
    with runtime.begin() as db:
        db.execute(text("SELECT set_config('plantiq.actor',:id,true)"), {"id": str(actor)})
        db.execute(text("SELECT set_config('plantiq.tenant',:id,true)"), {"id": ids["Lampung"]})
        assert db.execute(text("SELECT count(*) FROM tenants")).scalar_one() == 0
        assert db.execute(text("SELECT count(*) FROM workspace_members()")).scalar_one() == 0
        db.execute(text("SELECT set_config('plantiq.tenant',:id,true)"), {"id": ids["Bengkulu"]})
        assert db.execute(text("SELECT name FROM tenants")).scalar_one() == "Bengkulu"
        assert db.execute(text("SELECT count(*) FROM workspace_members()")).scalar_one() == 0
    with pytest.raises(ProgrammingError, match="permission denied"):
        with runtime.begin() as db:
            db.execute(text("DELETE FROM audit_events"))


def test_https_requires_secure_cookie(databases):
    _, runtime, _ = databases
    origin = "https://demo.example.test"
    cfg = Settings(database_url=SecretStr("unused"), origin=origin)
    with TestClient(create_app(cfg, runtime), base_url=origin) as client:
        result = login(client, headers={**HEADERS, "Origin": origin})
        assert result.status_code == 200
        assert result.headers["set-cookie"].startswith("__Host-plantiq=")
        assert "secure" in result.headers["set-cookie"].lower()
        assert "domain=" not in result.headers["set-cookie"].lower()


REQUEST = "/api/password/request"
RESET = "/api/password/reset"
MAIL = {"email": "local@example.org", "locale": "id-ID"}


def test_mail_disabled(client):
    result = client.post(REQUEST, json=MAIL, headers=HEADERS)
    assert result.status_code == 503 and result.json()["code"] == "mailDisabled"


@pytest.fixture
def mailbox(databases, monkeypatch):
    admin, runtime, _ = databases
    with admin.begin() as db:
        db.execute(text("TRUNCATE rate_windows, sessions, audit_events, password_resets"))
        db.execute(
            text("""
            INSERT INTO accounts(email,password_hash,google_subject,active)
            VALUES ('local@example.org',:hash,NULL,true),
                   ('off@example.org',:hash,NULL,false),
                   ('invited@example.org',NULL,NULL,true),
                   ('google@example.org',NULL,'mock-sub',true)
        """),
            {"hash": passwords.hash(PASSWORD)},
        )
    smtp = MagicMock()
    monkeypatch.setattr(recovery.smtplib, "SMTP_SSL", smtp)
    cfg = Settings(
        database_url=SecretStr("unused"),
        origin=URL,
        gmail_sender="mock@example.org",
        gmail_app_password=SecretStr("fake"),
    )
    with TestClient(create_app(cfg, runtime), headers=HEADERS) as c:
        yield c, smtp, smtp.return_value.__enter__.return_value
    with admin.begin() as db:
        db.execute(text("TRUNCATE sessions, audit_events, password_resets"))
        db.execute(text("DELETE FROM accounts WHERE email LIKE '%@example.org'"))


def get_code(c, inbox, locale="id-ID"):
    res = c.post(REQUEST, json={**MAIL, "locale": locale})
    assert res.status_code == 202 and res.json() == {"ok": True}
    msg = inbox.send_message.call_args.args[0]
    assert msg["To"] == MAIL["email"]
    return re.search(r"[0-9]{8}", msg.get_content()).group()


def test_local_reset(mailbox, databases):
    c, smtp, inbox = mailbox
    local = {"email": MAIL["email"], "password": PASSWORD}
    assert c.post("/api/login", json=local).status_code == 200
    old = c.cookies["plantiq_local"]
    assert c.post("/api/login", json=local).status_code == 200
    assert c.post(REQUEST, json=MAIL, headers={"origin": "https://other.test"}).status_code == 403
    code = get_code(c, inbox)
    assert smtp.call_args.args == ("smtp.gmail.com", 465)
    assert smtp.call_args.kwargs["context"].check_hostname
    assert c.post(REQUEST, json=MAIL).status_code == 429
    new = {**local, "password": secrets.token_urlsafe(24)}
    body = {**new, "code": code}
    with databases[0].begin() as db:
        assert (
            db.execute(text("SELECT code_hash FROM password_resets"))
            .scalar_one()
            .startswith("$argon2id$")
        )
    assert c.post(RESET, json=body, headers={"X-PlantIQ": "0"}).status_code == 403
    assert c.post(RESET, json={**body, "password": "short"}).status_code == 422
    assert c.post(RESET, json=body).status_code == 200
    assert c.get("/api/session").status_code == 401
    c.cookies.clear()
    c.cookies.set("plantiq_local", old)
    assert c.get("/api/session").status_code == 401
    assert c.post(RESET, json=body).status_code == 400
    assert c.post("/api/login", json=local).status_code == 401
    assert c.post("/api/login", json=new).status_code == 200


def test_recovery_hourly_limit(mailbox, databases):
    c, smtp, _ = mailbox
    address = {**MAIL, "email": "unknown@example.org"}
    for _ in range(5):
        assert c.post(REQUEST, json=address).status_code == 202
        with databases[0].begin() as db:
            db.execute(text("UPDATE rate_windows SET starts_at=starts_at-interval '61 seconds'"))
    result = c.post(REQUEST, json=address)
    assert result.status_code == 429 and result.json()["code"] == "mailLimited"
    smtp.assert_not_called()


def test_private_request(mailbox):
    c, smtp, _ = mailbox
    for email in [
        "invited@example.org",
        "google@example.org",
        "off@example.org",
        "unknown@example.org",
        "admin@example.test",
    ]:
        result = c.post(REQUEST, json={**MAIL, "email": email})
        assert result.status_code == 202 and result.json() == {"ok": True}
        assert (
            c.post(
                RESET, json={"email": email, "password": PASSWORD, "code": "00000000"}
            ).status_code
            == 400
        )
    smtp.assert_not_called()


@pytest.mark.parametrize("scenario", ["expiry", "attempts", "resend", "disable", "smtp"])
def test_reset_rejection(mailbox, databases, scenario, monkeypatch):
    c, _, inbox = mailbox
    codes = iter([1234567, 2345678])
    monkeypatch.setattr(recovery.secrets, "randbelow", lambda _: next(codes))
    if scenario == "smtp":
        inbox.send_message.side_effect = OSError("unavailable")
    code = get_code(c, inbox, "zh-CN")
    assert code == "01234567"
    body = {"email": MAIL["email"], "password": PASSWORD, "code": code}
    with databases[0].begin() as db:
        if scenario == "expiry":
            db.execute(text("UPDATE password_resets SET expires_at=now()"))
        if scenario == "disable":
            db.execute(text("UPDATE accounts SET active=false WHERE email='local@example.org'"))
        if scenario == "resend":
            db.execute(text("TRUNCATE rate_windows"))
    if scenario == "resend":
        assert get_code(c, inbox, "en-US") == "02345678"
    if scenario == "attempts":
        wrong = "00000000" if code != "00000000" else "11111111"
        for _ in range(5):
            assert c.post(RESET, json={**body, "code": wrong}).status_code == 400
    assert c.post(RESET, json=body).json() == {"code": "codeInvalid"}


def test_google_not_configured(client):
    assert client.post("/api/google/challenge", headers=HEADERS).json() == {"enabled": False}
    res = client.post("/api/google/login", headers=HEADERS, json={"credential": "fixture"})
    assert res.status_code == 503


def test_google_flow(databases, monkeypatch, tmp_path):
    admin, runtime, ids = databases
    config_file = tmp_path / "google-client-id"
    cfg = Settings(
        database_url=SecretStr("unused"),
        origin=URL,
        google_client_file=config_file,
        google_client_id=None,
    )
    email = "plantiq-invited@example.test"
    audience = "1234-example.apps.googleusercontent.com"

    def begin(c):
        return c.post("/api/google/challenge", headers=HEADERS).json()["nonce"]

    def complete(c, headers=HEADERS):
        return c.post("/api/google/login", headers=headers, json={"credential": "synthetic-token"})

    claims = {"sub": "example-id", "email": email, "email_verified": True, "hd": "example.test"}

    def verify(credential, transport, expected):
        assert credential == "synthetic-token"
        assert expected == audience
        return claims

    monkeypatch.setattr(google_login.id_token, "verify_oauth2_token", verify)
    with TestClient(create_app(cfg, runtime)) as c:
        assert not c.post("/api/google/challenge", headers=HEADERS).json()["enabled"]
        config_file.write_text(audience)
        assert c.post("/api/google/challenge").status_code == 403
        assert complete(c).status_code == 401
        claims["nonce"] = begin(c)
        assert complete(c).status_code == 401  # No invitation
        with admin.begin() as db:
            google_login.invite_demo(db, email)
            with pytest.raises(ValueError):
                google_login.invite_demo(db, "admin@example.test")
        claims["nonce"] = begin(c)
        assert complete(c, {}).status_code == 403
        assert complete(c).status_code == 200
        session = c.get("/api/session").json()
        assert session["email"] == email
        assert {t["name"]: t["role"] for t in session["tenants"]} == {
            "Lampung": "analyst",
            "Bengkulu": "analyst",
        }
        assert c.get(f"/api/tenants/{ids['Lampung']}/members").status_code == 403
        assert c.post(
            "/api/logout", headers={**HEADERS, "X-CSRF-Token": session["csrf"]}
        ).is_success
        assert complete(c).status_code == 401
        assert login(c, "plantiq-invited", password="invalid-account").status_code == 401
        for key, bad in [
            ("sub", "new-person"),
            ("nonce", "wrong"),
            ("email_verified", False),
            ("hd", None),
            ("email", "admin@example.test"),
        ]:
            claims["nonce"] = begin(c)
            old = claims[key]
            claims[key] = bad
            assert complete(c).status_code == 401
            claims[key] = old
        assert c.get("/api/session").status_code == 401
        claims["nonce"] = begin(c)
        with admin.begin() as db:
            db.execute(text("UPDATE google_challenges SET expires_at=now()"))
        assert complete(c).status_code == 401
        claims["nonce"] = begin(c)
        assert complete(c).status_code == 200
        with admin.begin() as db:
            db.execute(
                text("UPDATE accounts SET active=false WHERE email=:email"), {"email": email}
            )
        assert c.get("/api/session").status_code == 401
        claims["nonce"] = begin(c)
        assert complete(c).status_code == 401


def test_revoke(databases, client):
    admin, _, ids = databases
    login(client, "audit")
    with admin.begin() as db:
        db.execute(text("DELETE FROM memberships WHERE role='auditor'"))
    assert client.get("/api/session").json()["tenants"] == []
    assert client.get(f"/api/tenants/{ids['Lampung']}/audit").status_code == 403

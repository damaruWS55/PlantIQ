import csv
import io
import json
import os
import re
import secrets
import zipfile
from concurrent.futures import ThreadPoolExecutor
from threading import Barrier
from unittest.mock import MagicMock
from uuid import uuid4

import pytest
from alembic import command
from alembic.config import Config
from fastapi.testclient import TestClient
from pydantic import SecretStr
from sqlalchemy import create_engine, text
from sqlalchemy.exc import DBAPIError, IntegrityError, ProgrammingError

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
                text(
                    "TRUNCATE audit_events, sessions, memberships, password_resets, accounts,"
                    "site_decisions,site_observations,site_reviewers,candidate_sites,"
                    "gis_scenes,gis_imagery_checks,gis_publishers,gis_revisions,gis_features,gis_reviewers"
                )
            )
        command.downgrade(config, "base")
        admin.dispose()


@pytest.fixture
def client(databases, tmp_path):
    admin, runtime, _ = databases
    with admin.begin() as db:
        db.execute(text("TRUNCATE rate_windows, sessions, audit_events, password_resets"))
    cfg = Settings(
        weather_dir=tmp_path,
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


def test_weather_permissions_and_export(client, databases, tmp_path):
    from plantiq.weather import REFERENCE

    _, _, ids = databases
    url = f"/api/tenants/{ids['Lampung']}/"
    folder = tmp_path / "18"
    folder.mkdir()
    row = dict(date="2024-01-01", rain=0, temp=23)
    (folder / "current.json").write_text(
        json.dumps(
            dict(
                province="18",
                source="fixture",
                point=[105.25, -5.43],
                origin="synthetic",
                version="abc",
                revision="v1",
                rights=REFERENCE,
                days=[row],
                latest=row,
                sources=["fixture"],
                start=row["date"],
                through=row["date"],
                fetched="2024-01-02",
                availability="first_seen_at_fetch",
            )
        )
    )
    export = url + "weatherExport?province=18&start=2024-01-01&end=2024-01-01&version="
    assert client.get(export + "abc").status_code == 401
    login(client, "audit")
    assert client.get(url + "weatherSummary").json()["latest"]["rain"] == 0
    assert client.get(url + "weatherData").status_code == 403
    assert client.get(export + "abc").status_code == 403
    login(client, "admin")
    assert client.get(url + "weatherData?province=17").status_code == 403
    assert client.get(url + "weatherData").json()["days"] == [row]
    assert client.get(export + "stale").status_code == 409
    with zipfile.ZipFile(io.BytesIO(client.get(export + "abc").content)) as z:
        [legacy] = csv.DictReader(z.read("daily.csv").decode().splitlines())
        assert legacy["rain_first_seen_utc"] == legacy["temp_first_seen_utc"] == ""
    # A trace change must invalidate the archive even with identical readings.
    current = folder / "current.json"
    snapshot = json.loads(current.read_text())
    at = "2024-01-02T00:00:00+00:00"
    snapshot.update(firstSeen={row["date"]: {"rain": at, "temp": at}}, availabilityVersion="v2")
    current.write_text(json.dumps(snapshot))
    assert "firstSeen" not in client.get(url + "weatherData").json()
    with zipfile.ZipFile(io.BytesIO(client.get(export + "abc").content)) as z:
        [latest] = csv.DictReader(z.read("daily.csv").decode().splitlines())
        assert latest["rain_first_seen_utc"] == latest["temp_first_seen_utc"] == at
    login(client, "analyst")
    assert client.get(export + "abc").status_code == 403


def test_sites(client, databases, tmp_path):
    admin, runtime, ids = databases
    base = f"/api/tenants/{ids['Lampung']}/sites"
    other = f"/api/tenants/{ids['Bengkulu']}/sites"
    assert client.get(base).status_code == 401
    login(client)
    hdr = {**HEADERS, "X-CSRF-Token": client.get("/api/session").json()["csrf"]}

    def get(site):
        return client.get(base, params={"site": site}).json()["profile"]

    def ph(profile):
        return next(g for g in profile["groups"] if g["attribute"] == "soil_ph")

    def post(body):
        return client.post(base, json=body, headers=hdr)

    data = client.get(base + "?province=18").json()
    first, second = [r["id"] for r in data["sites"]]
    a, b = get(first), get(second)
    assert first != second and a["weatherPoint"] == b["weatherPoint"] == "18"
    assert client.get(other + "?site=" + first).status_code == 403
    assert client.get(base + "?province=11").json()["sites"] == []
    assert client.get(other[:-1] + "Export?site=" + first).status_code == 403
    samples = ph(a)["samples"]
    assert ph(a)["pending"] and ph(a)["reference"] is None and ph(a)["canReview"]
    export = base[:-1] + "Export?site=" + first

    def download():
        with zipfile.ZipFile(io.BytesIO(client.get(export).content)) as zip_file:
            return json.loads(zip_file.read("profile.json"))

    assert ph(download())["reference"] is None
    paused = Settings(
        weather_dir=tmp_path,
        database_url=SecretStr(os.environ["PLANTIQ_DATABASE_URL"]),
        origin=URL,
        processing_paused=True,
    )
    with TestClient(create_app(paused, runtime)) as reader:
        login(reader)
        readonly = {**HEADERS, "X-CSRF-Token": reader.get("/api/session").json()["csrf"]}
        assert reader.get(base + "?site=" + first).json()["exportReady"]
        assert reader.get(export).content == client.get(export).content
        assert reader.get(base[:-1] + "Export?site=" + second).status_code == 503
        assert (
            reader.post(
                base, json=dict(kind="create", province="18", code="PAUSE"), headers=readonly
            ).status_code
            == 503
        )
    assert [s["value"] for s in ph(download())["samples"]] == ["5.2", "5.8"]
    review = dict(
        kind="review",
        site=first,
        revision=ph(a)["revision"],
        chosen=samples[1]["id"],
        reason="Fixture checked",
    )
    assert post(dict(review, reason="  ")).status_code == 422
    assert post(dict(review, chosen=ph(b)["samples"][0]["id"])).status_code == 409
    assert post(review).status_code == 201
    assert client.get(export + "&version=" + a["version"]).status_code == 409
    assert post(review).status_code == 409
    assert ph(download())["reference"] == "5.8" and get(second) == b
    assert "reviewer" not in download()["history"][0]
    add = dict(
        kind="add",
        site=first,
        attribute="soil_ph",
        value="6.20",
        source="SIM-C",
        observed="2026-12-01",
    )
    assert client.post(base, json=add, headers=HEADERS).status_code == 403
    assert post(dict(add, value="16")).status_code == 422
    assert post(dict(add, attribute="area")).status_code == 422
    assert post(add).status_code == 201 and post(add).status_code == 409
    updated = get(first)
    assert ph(updated)["pending"] and not ph(updated)["canReview"]
    assert ph(updated)["reference"] is None and get(second) == b
    assert post(dict(review, revision=ph(updated)["revision"])).status_code == 409
    create = dict(kind="create", province="18", code="NEW-01")
    assert post(dict(create, province="17")).status_code == 409
    new = post(create)
    assert new.status_code == 201 and post(create).status_code == 409
    assert get(new.json()["id"])["groups"] == []
    with runtime.begin() as db:
        for table in ["candidate_sites", "site_decisions", "site_observations", "weather_points"]:
            assert db.scalar(text(f"SELECT count(*) FROM {table}")) == 0
    login(client, "audit")
    hdr["X-CSRF-Token"] = client.get("/api/session").json()["csrf"]
    assert get(first)["history"][0]["reason"] == review["reason"]
    assert client.get(export).status_code == 403 and post(add).status_code == 403
    with admin.begin() as db:
        assert (
            db.scalar(
                text("SELECT count(*) FROM audit_events WHERE action='siteReview' AND NOT allowed")
            )
            >= 3
        )


def test_site_lead_designation_requires_current_grant(client, databases):
    admin, _, ids = databases
    base = f"/api/tenants/{ids['Bengkulu']}/sites"
    login(client, "analyst")
    hdr = {**HEADERS, "X-CSRF-Token": client.get("/api/session").json()["csrf"]}
    site = client.get(base + "?province=17").json()["profile"]
    group = next(g for g in site["groups"] if g["pending"])
    command = dict(
        kind="review",
        site=site["id"],
        revision=group["revision"],
        chosen=group["samples"][0]["id"],
        reason="Synthetic test",
    )
    assert not group["canReview"]
    assert client.post(base, json=command, headers=hdr).status_code == 409
    with admin.begin() as db:
        db.execute(
            text("""INSERT INTO site_reviewers (tenant_id,actor_id,designation)
            SELECT :tenant,id,'science_lead' FROM accounts WHERE email='analyst@example.test'
            """),
            dict(tenant=ids["Bengkulu"]),
        )
    assert client.post(base, json=command, headers=hdr).status_code == 201
    with admin.begin() as db:
        db.execute(text("DELETE FROM site_reviewers WHERE designation='science_lead'"))
    assert client.get(base).json()["profile"]["history"][0]["reason"] == "Synthetic test"


def test_csrf_rotation_logout(client):
    assert login(client, headers={}).status_code == 403
    assert login(client, headers={**HEADERS, "Origin": "https://example.org"}).status_code == 403
    response = login(client)
    assert "httponly" in response.headers["set-cookie"].lower()
    assert response.json() == client.get("/api/session").json()
    first = response.json()["tenants"][0]
    assert first["region"]["name"] == first["name"]
    assert "region" not in response.json()["tenants"][1]
    assert response.headers["cache-control"] == "no-store"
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
        logged_in = complete(c)
        assert logged_in.status_code == 200
        session = c.get("/api/session").json()
        assert logged_in.json() == session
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


def test_boundary_review(databases):
    admin, runtime, ids = databases
    tenant = ids["Bengkulu"]
    with admin.begin() as owner:
        actors = dict(owner.execute(text("SELECT email,id FROM accounts")).all())
        reviewer = actors["admin@example.test"]
        editor = actors["analyst@example.test"]
        owner.execute(
            text("INSERT INTO gis_reviewers VALUES (:tenant,:actor,'gis_reviewer')"),
            [{"tenant": tenant, "actor": actor} for actor in (reviewer, editor)],
        )

    with runtime.connect() as db:

        def scope(actor, organization=tenant):
            db.execute(
                text(
                    "SELECT set_config('plantiq.actor',:actor,true), "
                    "set_config('plantiq.tenant',:tenant,true)"
                ),
                {"actor": str(actor), "tenant": organization},
            )

        def feature(code, parent=None):
            return db.scalar(
                text("""
                    INSERT INTO gis_features(tenant_id,kind,code,province,estate_id)
                    VALUES (:tenant,:kind,:code,'17',:parent) RETURNING id
                """),
                dict(tenant=tenant, kind="block" if parent else "estate", code=code, parent=parent),
            )

        def draft(target, west, east):
            return db.scalar(
                text("""
                    INSERT INTO gis_revisions(tenant_id,feature_id,shape,source,origin)
                    VALUES (:tenant,:target,
                        ST_Multi(ST_MakeEnvelope(:west,-4,:east,-3.99,4326)),
                        'test','synthetic') RETURNING id
                """),
                dict(tenant=tenant, target=target, west=west, east=east),
            )

        def transition(key, state, version, reason=None):
            return db.execute(
                text("""
                    UPDATE gis_revisions SET state=:state, version=:version, reason=:reason
                    WHERE id=:key RETURNING state
                """),
                dict(key=key, state=state, version=version, reason=reason),
            ).scalar_one()

        def submit(target, west, east):
            scope(editor)
            key = draft(target, west, east)
            transition(key, "submitted", 2)
            scope(reviewer)
            return key

        scope(editor)
        estate = feature("ESTATE-01")
        first = feature("BLOCK-01", estate)
        second = feature("BLOCK-02", estate)
        with pytest.raises(IntegrityError), db.begin_nested():
            draft(estate, 102, 102)
        with pytest.raises(IntegrityError), db.begin_nested():
            db.execute(
                text("""
                    INSERT INTO gis_revisions(tenant_id,feature_id,shape,source,origin)
                    VALUES (:tenant,:target,ST_GeomFromText(
                        'MULTIPOLYGON(((102 -4,103 -3,103 -4,102 -3,102 -4)))',4326),
                        'self-intersection','synthetic')
                """),
                dict(tenant=tenant, target=estate),
            )
        key = draft(estate, 102, 102.03)
        transition(key, "draft", 2)
        with pytest.raises(DBAPIError, match="stale_revision"), db.begin_nested():
            transition(key, "draft", 2)
        transition(key, "submitted", 3)
        with pytest.raises(ProgrammingError, match="review_denied"), db.begin_nested():
            transition(key, "approved", 4, "Self review")
        scope(reviewer)
        with pytest.raises(ProgrammingError, match="review_denied"), db.begin_nested():
            db.execute(
                text("""
                    UPDATE gis_revisions SET version=4, state='approved',
                        shape=ST_Translate(shape,0.01,0), reason='Modified during review'
                    WHERE id=:id
                """),
                {"id": key},
            )
        with pytest.raises(IntegrityError, match="review_reason_required"), db.begin_nested():
            transition(key, "approved", 4)
        transition(key, "approved", 4, "Survey checked")
        first_id = submit(first, 102, 102.01)
        transition(first_id, "approved", 3, "Inside estate")
        adjacent = submit(second, 102.01, 102.02)
        assert db.scalar(text("SELECT count(*) FROM gis_overlaps")) == 0
        transition(adjacent, "approved", 3, "Shared edge")
        overlap = submit(second, 102.005, 102.02)
        assert db.scalar(
            text("SELECT area_m2 FROM gis_overlaps WHERE revision_id=:id"), {"id": overlap}
        ) == pytest.approx(614_000, rel=0.01)
        with pytest.raises(IntegrityError, match="block_overlap"), db.begin_nested():
            transition(overlap, "approved", 3, "Overlapping")
        transition(overlap, "rejected", 3, "Correct overlap")
        with pytest.raises(ProgrammingError, match="review_denied"), db.begin_nested():
            transition(overlap, "draft", 4)
        outside = submit(second, 102.02, 102.04)
        with pytest.raises(IntegrityError, match="outside_estate"), db.begin_nested():
            transition(outside, "approved", 3, "Crosses estate boundary")
        transition(outside, "rejected", 3, "Outside estate")
        shrink = submit(estate, 102, 102.015)
        with pytest.raises(IntegrityError, match="estate_excludes_block"), db.begin_nested():
            transition(shrink, "approved", 3, "Would exclude part of a block")
        assert (
            db.scalar(text("SELECT id FROM gis_current WHERE feature_id=:id"), {"id": second})
            == adjacent
        )
        area, error = db.execute(
            text("""
            SELECT area_m2, ST_HausdorffDistance(shape,ST_Transform(ST_Transform(shape,32748),4326))
            FROM gis_current WHERE id=:id
        """),
            {"id": first_id},
        ).one()
        assert area == pytest.approx(1_228_000, rel=0.01)
        assert error < 1e-8
        scope(reviewer, ids["Lampung"])
        assert db.scalar(text("SELECT count(*) FROM gis_current")) == 0
        with pytest.raises(ProgrammingError), db.begin_nested():
            feature("OTHER")


def test_gis_api(client, databases):
    admin, runtime, ids = databases
    base = f"/api/tenants/{ids['Bengkulu']}/gis"
    other = f"/api/tenants/{ids['Lampung']}/gis"
    assert client.get(base).status_code == 401

    def sign_in(user):
        assert login(client, user).status_code == 200
        return {**HEADERS, "X-CSRF-Token": client.get("/api/session").json()["csrf"]}

    def polygon(west, east):
        ring = [[west, -4], [east, -4], [east, -3.99], [west, -3.99], [west, -4]]
        return dict(type="Polygon", coordinates=[ring])

    def post(body, status=200):
        response = client.post(base, headers=headers, json=body)
        assert response.status_code == status, response.text
        return response.json()

    def target(row):
        return {key: row[key] for key in ("feature", "revision", "version")}

    def submit(row):
        return post(dict(kind="submit", **target(row)))

    def approve(row, status=200):
        return post(
            dict(kind="review", decision="approved", reason="Fixture", **target(row)), status
        )

    with admin.begin() as db:
        db.execute(text("DELETE FROM gis_reviewers WHERE tenant_id=:t"), dict(t=ids["Bengkulu"]))
        db.execute(
            text("""
            INSERT INTO gis_reviewers SELECT :t,id,'gis_reviewer' FROM accounts
            WHERE email='admin@example.test'
        """),
            dict(t=ids["Bengkulu"]),
        )
    headers = sign_in("analyst")
    geometry = polygon(102, 102.03)
    estate = dict(
        kind="create",
        code="GIS-17",
        featureType="estate",
        province="17",
        origin="synthetic",
        source="Fixture",
        geometry=geometry,
    )
    assert client.post(base, headers=HEADERS, json=estate).status_code == 403
    assert client.post(other, headers=headers, json=estate).status_code == 403
    assert client.get(base + "?bbox=10,1,5,0").status_code == 422
    assert client.get(base + "?view=history").status_code == 422
    post(dict(estate, geometry=polygon(181, 182)), 422)
    post(dict(estate, geometry=polygon(102, 102)), 422)
    post(dict(estate, source="x" * 524289), 422)
    post(dict(estate, province="99"), 422)
    row = post(estate, 201)
    post(estate, 409)
    update = dict(
        kind="save", **target(row), geometry=geometry, origin="synthetic", source="Update"
    )
    edited = post(update)
    assert post(update, 409)["code"] == "gisConflict"
    pending = submit(edited)
    approve(pending, 403)
    assert not client.get(base).json()["features"]
    assert not client.get(base + "?view=open").json()["features"][0]["properties"]["canReview"]
    headers = sign_in("admin")
    assert client.get(base + "?view=open").json()["features"][0]["properties"]["canReview"]
    approve(pending)
    approve(pending, 409)
    assert not client.get(other).json()["features"]
    assert client.get(other + "?view=history&feature=" + row["feature"]).json()["features"] == []
    assert (
        client.get(base + "?bbox=102.02,-4.1,103,-3.75").json()["features"][0]["id"]
        == row["feature"]
    )
    assert not client.get(base + "?bbox=103,-4.1,104,-3.75").json()["features"]
    assert not client.get(base + "?province=18").json()["features"]
    assert client.get(base + "/tiles/1/2/0.mvt").status_code == 422
    path = "/tiles/12/3208/2093.mvt"
    tile = client.get(base + path)
    assert tile.status_code == 200 and b"GIS-17" in tile.content
    assert "no-store" in tile.headers["cache-control"]
    assert not client.get(other + path).content
    headers = sign_in("analyst")
    block = dict(
        estate,
        featureType="block",
        estate=row["feature"],
        code="B17",
        geometry=polygon(102, 102.01),
    )
    first = submit(post(block, 201))
    second = submit(post(dict(block, code="B18"), 201))
    headers = sign_in("admin")
    query = f"/imagery?block={first['feature']}&revision={first['revision']}"
    assert client.get(base + query).json()["provisional"]
    assert client.get(other + query).status_code == 403
    assert client.get(base + query.replace(first["feature"], second["feature"])).status_code == 403
    approve(first)
    from psycopg.types.json import Jsonb

    with admin.begin() as db:
        for n, source, coverage in [
            (1, "landsat-c2-l2", 1),
            (2, "landsat-c2-l2", 0.95),
            (2, "sentinel-2-l2a", 0.8),
            (2, "sentinel-2-l2a", 0.6),
            (3, "landsat-c2-l2", 0.7999),
        ]:
            db.execute(
                text("""INSERT INTO gis_scenes
                (tenant_id,feature_id,revision,scene,source,platform,captured,resolution,coverage,means,preview)
                VALUES (:t,:f,:r,:scene,:source,'fixture',:captured,10,:coverage,:means,:preview)
            """),
                dict(
                    t=ids["Bengkulu"],
                    f=first["feature"],
                    r=first["revision"],
                    source=source,
                    scene=f"{source}-{n}" if coverage != 0.6 else "adjacent-tile",
                    captured=f"2026-01-0{n}T00:00:00Z",
                    coverage=coverage,
                    means=Jsonb(dict(NDVI=0.4, EVI=0.3, NDMI=-0.15, NDWI=0))
                    if coverage >= 0.8
                    else None,
                    preview=Jsonb({"quality": "AQ=="}),
                ),
            )
    response = client.get(base + query)
    assert response.headers["cache-control"] == "no-store"
    payload = response.json()
    assert not payload["provisional"] and payload["observations"][0]["means"] is None
    assert len(payload["observations"]) == 4
    assert payload["observations"][1]["coverage"] == 0.8
    assert set(payload["images"]) == {"landsat-c2-l2-3", "sentinel-2-l2a-2"}
    assert client.get(other + query).status_code == 403
    assert approve(second, 409)["code"] == "gisOverlap"
    overlaps = client.get(base + "?view=overlaps&feature=" + second["feature"]).json()
    assert overlaps["features"][0]["properties"]["neighbor"] == first["feature"]
    post(dict(kind="review", decision="rejected", reason="Overlap", **target(second)))
    revision = dict(
        kind="revise",
        feature=second["feature"],
        baseRevision=second["revision"],
        geometry=polygon(102.01, 102.02),
        source="Correction",
        origin="synthetic",
    )
    post(dict(revision, baseRevision=first["revision"]), 409)
    revised = submit(post(revision, 201))
    approve(revised, 403)
    history = client.get(base + "?view=history&feature=" + second["feature"]).json()["features"]
    assert [item["properties"]["state"] for item in history] == ["submitted", "rejected"]
    assert history[1]["properties"]["reason"] == "Overlap"
    latest = client.get(base + "?view=latest&province=17").json()["features"]
    assert len(latest) == 3
    assert [f["id"] for f in latest if f["properties"]["hasEarlier"]] == [second["feature"]]
    assert all(f["properties"]["parentReady"] for f in latest)
    assert [f["properties"]["state"] for f in latest if f["id"] == second["feature"]] == [
        "submitted"
    ]
    assert not client.get(other + "?view=latest").json()["features"]
    page = client.get(base + "?limit=1").json()
    next_page = client.get(base, params={"before": page["nextBefore"]}).json()
    assert page["features"][0]["id"] != next_page["features"][0]["id"]
    headers = sign_in("audit")
    assert client.get(other).status_code == 200
    assert client.post(other, json=estate, headers=headers).status_code == 403
    assert client.get(base + path).status_code == 403
    with runtime.begin() as db:
        assert db.scalar(text("SELECT count(*) FROM gis_revisions")) == 0


def test_gis_competing_edits_and_pause(databases):
    _, _, ids = databases
    settings = Settings(database_url=SecretStr(os.environ["PLANTIQ_DATABASE_URL"]))
    path = f"/api/tenants/{ids['Lampung']}/gis"
    shape = dict(
        type="MultiPolygon",
        coordinates=[[[[105, -5], [105.01, -5], [105.01, -4.99], [105, -4.99], [105, -5]]]],
    )
    fields = dict(geometry=shape, origin="synthetic", source="Test survey")

    def sign_in(browser):
        assert login(browser).is_success
        return {**HEADERS, "X-CSRF-Token": browser.get("/api/session").json()["csrf"]}

    with TestClient(create_app(settings)) as first, TestClient(create_app(settings)) as second:
        headers = sign_in(first)
        other_headers = sign_in(second)
        created = first.post(
            path,
            headers=headers,
            json=dict(kind="create", featureType="estate", code="GIS-18", province="18", **fields),
        )
        assert created.status_code == 201
        row = created.json()
        assert row["areaM2"] == pytest.approx(1_226_000, rel=0.01)
        barrier = Barrier(2, timeout=10)

        def save(browser, auth, source):
            body = dict(
                kind="save", feature=row["feature"], revision=row["revision"], version=1, **fields
            )
            body["source"] = source
            barrier.wait()
            return browser.post(path, headers=auth, json=body).status_code

        with ThreadPoolExecutor(max_workers=2) as workers:
            a = workers.submit(save, first, headers, "A")
            b = workers.submit(save, second, other_headers, "B")
            statuses = [a.result(), b.result()]
        assert sorted(statuses) == [200, 409]

    with TestClient(create_app(settings.model_copy(update={"processing_paused": True}))) as paused:
        headers = sign_in(paused)
        response = paused.get(path, params={"view": "open", "feature": row["feature"]})
        saved = response.json()["features"][0]["properties"]
        assert saved["version"] == 2 and saved["source"] == ("A" if statuses[0] == 200 else "B")
        submit = dict(kind="submit", feature=row["feature"], revision=row["revision"], version=2)
        assert paused.post(path, headers=headers, json=submit).status_code == 503


def test_gmail_auditor(databases, client, monkeypatch):
    admin, runtime, ids = databases
    path = f"/api/tenants/{ids['Lampung']}/members"
    other = f"/api/tenants/{ids['Bengkulu']}/members"
    email = f"fixture{uuid4().hex[:10]}@gmail.com"
    body = {"email": email.upper()}
    assert client.post(path, json=body).status_code == 401
    session = login(client).json()
    headers = {**HEADERS, "X-CSRF-Token": session["csrf"]}
    assert client.post(path, json=body, headers=HEADERS).status_code == 403
    assert client.post(other, json=body, headers=headers).status_code == 403
    for invalid in [{"email": "test@example.test"}, {**body, "role": "admin"}]:
        assert client.post(path, json=invalid, headers=headers).status_code == 422
    with runtime.begin() as db:
        assert not db.scalar(text("SELECT add_gmail_auditor(:e)"), {"e": email})
    with admin.begin() as db:
        db.execute(
            text("INSERT INTO accounts(email,active) VALUES ('disabled.fixture@gmail.com',false)")
        )
    assert (
        client.post(path, json={"email": "disabled.fixture@gmail.com"}, headers=headers).status_code
        == 409
    )
    result = client.post(path, json=body, headers=headers)
    assert result.status_code == 201 and result.json() == {"email": email, "role": "auditor"}
    assert client.post(path, json=body, headers=headers).status_code == 409
    assert result.json() in client.get(path).json()
    events = client.get(path.replace("/members", "/audit")).json()
    assert sum(e["action"] == "memberAdd" and e["allowed"] for e in events) == 1
    cfg = Settings(
        database_url=SecretStr("unused"),
        origin=URL,
        google_client_id="1234-example.apps.googleusercontent.com",
    )
    with TestClient(create_app(cfg, runtime)) as guest:
        nonce = guest.post("/api/google/challenge", headers=HEADERS).json()["nonce"]
        claims = {"email": email, "email_verified": True, "nonce": nonce, "sub": str(uuid4())}
        monkeypatch.setattr(google_login, "verified_claims", lambda *_: claims)
        account = guest.post(
            "/api/google/login", json={"credential": "fake"}, headers=HEADERS
        ).json()
        assert [(t["name"], t["role"]) for t in account["tenants"]] == [("Lampung", "auditor")]
        assert "gisWrite" not in account["tenants"][0]["permissions"]
        assert guest.get(path).status_code == 403
        assert (
            guest.post(
                path, json=body, headers={**HEADERS, "X-CSRF-Token": account["csrf"]}
            ).status_code
            == 403
        )


def test_revoke(databases, client):
    admin, _, ids = databases
    login(client, "audit")
    with admin.begin() as db:
        db.execute(text("DELETE FROM memberships WHERE role='auditor'"))
    assert client.get("/api/session").json()["tenants"] == []
    assert client.get(f"/api/tenants/{ids['Lampung']}/audit").status_code == 403
    assert client.get(f"/api/tenants/{ids['Lampung']}/weatherSummary").status_code == 403

from collections.abc import AsyncIterator, Callable
from contextlib import asynccontextmanager
from secrets import compare_digest, token_urlsafe
from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, BackgroundTasks, Depends, FastAPI, Query, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse, Response
from pydantic import BaseModel, ConfigDict, Field, RootModel, SecretStr, ValidationError
from sqlalchemy import Connection, Engine, create_engine, text
from sqlalchemy.exc import DBAPIError

from plantiq import gis, google_login, imagery, recovery, sites, weather
from plantiq.access import PERMISSIONS, audit, authenticate, digest, identify, scope, throttle
from plantiq.config import Settings


class Credentials(BaseModel):
    model_config = ConfigDict(extra="forbid")
    email: str = Field(min_length=3, max_length=254, pattern=r"^[^@\s]+@[^@\s]+$")
    password: SecretStr = Field(min_length=1, max_length=256)


class GmailMember(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)
    email: str = Field(max_length=254, pattern=r"(?i)^[a-z0-9]+([.][a-z0-9]+)*@gmail[.]com$")


class GoogleCredential(BaseModel):
    model_config = ConfigDict(extra="forbid")
    credential: SecretStr = Field(min_length=1, max_length=8192)


def reply(data: object, status: int = 200) -> JSONResponse:
    return JSONResponse(data, status_code=status, headers={"Cache-Control": "no-store"})


def error(code: str, status: int) -> JSONResponse:
    response = reply({"code": code}, status)
    if status == 429:
        response.headers["Retry-After"] = "60"
    return response


def csrf(token: str) -> str:
    return digest("csrf:" + token)


class BoundaryInput(RootModel[gis.Command]):
    pass


async def boundary_input(request: Request) -> gis.Command:
    payload = bytearray()
    async for chunk in request.stream():
        if len(payload) + len(chunk) > 524288:
            raise RequestValidationError([])
        payload.extend(chunk)
    try:
        return BoundaryInput.model_validate_json(payload).root
    except ValidationError:
        raise RequestValidationError([]) from None


def stored_zip(
    db: Connection, tenant: UUID, key: str, paused: bool, build: Callable[[], bytes]
) -> bytes | None:
    args = dict(t=tenant, k=digest(key))
    db.execute(
        text("SELECT pg_advisory_xact_lock(hashtextextended(:key,0))"),
        dict(key="export:" + str(tenant)),
    )
    content = db.scalar(
        text("""
        SELECT content FROM saved_exports WHERE tenant_id=:t AND cache_key=:k
    """),
        args,
    )
    if content is not None:
        return bytes(content)
    if paused:
        return None
    data = build()
    if len(data) <= 524288:
        db.execute(
            text("""
            INSERT INTO saved_exports(tenant_id,cache_key,content) VALUES (:t,:k,:data)
        """),
            dict(**args, data=data),
        )
        db.execute(
            text("""
            DELETE FROM saved_exports WHERE tenant_id=:t AND cache_key IN
              (SELECT cache_key FROM saved_exports WHERE tenant_id=:t
               ORDER BY saved_at DESC,cache_key OFFSET 32)
        """),
            args,
        )
    return data


def create_app(settings: Settings | None = None, engine: Engine | None = None) -> FastAPI:
    cfg = settings or Settings()
    pool = engine or create_engine(
        cfg.database_url.get_secret_value(),
        pool_pre_ping=True,
        pool_size=3,
        max_overflow=2,
        hide_parameters=True,
    )

    @asynccontextmanager
    async def lifespan(app: FastAPI) -> AsyncIterator[None]:
        with pool.connect() as db:
            safe = db.execute(
                text("""
                SELECT rolname='plantiq_app' AND NOT rolsuper AND NOT rolbypassrls
                FROM pg_roles WHERE rolname=current_user
            """)
            ).scalar_one()
            if not safe:
                raise RuntimeError("A restricted plantiq_app role is required")
        yield
        if engine is None:
            pool.dispose()

    app = FastAPI(lifespan=lifespan, docs_url=None, redoc_url=None, openapi_url=None)
    routes = APIRouter(prefix="/api")

    @app.exception_handler(RequestValidationError)
    async def invalid(request: Request, exc: RequestValidationError) -> JSONResponse:
        if "/gis" in request.url.path:
            return error("gisInvalid", 422)
        return error("invalid", 422)

    def valid_origin(request: Request) -> bool:
        return (
            request.headers.get("origin") == cfg.origin and request.headers.get("x-plantiq") == "1"
        )

    def cookie(request: Request) -> str:
        return request.cookies.get(cfg.cookie, "")

    def session_payload(db: Connection, token: str) -> JSONResponse:
        actor = identify(db, token)
        if not actor:
            return error("session", 401)
        if throttle(db, "actor:" + str(actor.id), 120):
            audit(db, "limit", False, actor.id)
            return error("limited", 429)
        memberships = db.execute(
            text("SELECT tenant_id, role FROM memberships ORDER BY tenant_id")
        ).all()
        workspaces: list[dict[str, object]] = []
        for tenant_id, role in memberships:
            if role not in PERMISSIONS:
                continue
            # Keep the RLS scope local to this transaction, one organization at a time.
            db.execute(text("SELECT set_config('plantiq.tenant',:t,true)"), {"t": str(tenant_id)})
            row = db.execute(
                text("""
                SELECT name, ST_X(center) AS longitude, ST_Y(center) AS latitude
                FROM tenants WHERE id=:t
                """),
                {"t": tenant_id},
            ).first()
            if not row:
                continue
            item: dict[str, object] = dict(
                id=str(tenant_id), name=row.name, role=role, permissions=PERMISSIONS[role]
            )
            if not workspaces and "workspace" in PERMISSIONS[role]:
                item["region"] = dict(row._mapping)
            workspaces.append(item)
        return reply(dict(ok=True, email=actor.email, csrf=csrf(token), tenants=workspaces))

    def issue_session(db: Connection, request: Request, actor_id: UUID) -> JSONResponse:
        token = token_urlsafe(32)
        db.execute(
            text("DELETE FROM sessions WHERE digest=:old OR expires_at <= now()"),
            {"old": digest(cookie(request))},
        )
        db.execute(text("DELETE FROM rate_windows WHERE starts_at < now()-interval '1 day'"))
        db.execute(
            text("""
                INSERT INTO sessions VALUES (:digest,:actor,now()+interval '30 minutes')
            """),
            {"digest": digest(token), "actor": actor_id},
        )
        response = session_payload(db, token)
        if response.status_code != 200:
            db.execute(text("DELETE FROM sessions WHERE digest=:key"), {"key": digest(token)})
            return response
        response.set_cookie(
            cfg.cookie,
            token,
            max_age=1800,
            httponly=True,
            secure=cfg.secure,
            samesite="strict",
            path="/",
        )
        return response

    @routes.post("/login")
    def login(request: Request, credentials: Credentials) -> JSONResponse:
        with pool.begin() as db:
            if not valid_origin(request):
                audit(db, "csrf", False)
                return error("csrf", 403)
            ip = request.client.host if request.client else "unknown"
            email = credentials.email.lower()
            if throttle(db, "ip:" + ip, 30) or throttle(db, "login:" + email, 5):
                audit(db, "limit", False)
                return error("limited", 429)
            actor_id = authenticate(db, email, credentials.password.get_secret_value())
            audit(db, "login", actor_id is not None, actor_id)
            if not actor_id:
                return error("credentials", 401)
            return issue_session(db, request, actor_id)

    @routes.post("/password/request")
    def request_code(
        request: Request, body: recovery.RequestCode, tasks: BackgroundTasks
    ) -> JSONResponse:
        if not valid_origin(request):
            return error("csrf", 403)
        if not recovery.enabled(cfg):
            return error("mailDisabled", 503)
        ip = request.client.host if request.client else "unknown"
        email = body.email.lower()
        with pool.begin() as db:
            if throttle(db, "mail-ip:" + ip, 10) or throttle(db, "mail:" + email, 1):
                return error("limited", 429)
            if throttle(db, "mail-hour:" + email, 5, 3600):
                return reply({"code": "mailLimited"}, 429)
        tasks.add_task(recovery.send_code, pool, cfg, body)
        return reply({"ok": True}, 202)

    @routes.post("/password/reset")
    def reset_password(request: Request, body: recovery.Reset) -> JSONResponse:
        if not valid_origin(request):
            return error("csrf", 403)
        if not recovery.enabled(cfg):
            return error("mailDisabled", 503)
        if not body.password.get_secret_value().strip():
            return error("passwordLength", 422)
        ip = request.client.host if request.client else "unknown"
        with pool.begin() as db:
            if throttle(db, "reset-ip:" + ip, 30) or throttle(
                db, "reset:" + body.email.lower(), 10
            ):
                return error("limited", 429)
            ok = recovery.redeem(db, body)
            audit(db, "passwordReset", ok)
            return reply({"ok": True}) if ok else error("codeInvalid", 400)

    def client_id() -> str | None:
        value = cfg.google_client_id
        path = cfg.google_client_file
        if not value and path and path.is_file():
            value = path.read_text(encoding="utf-8").strip()
        return value if value and google_login.CLIENT_ID.fullmatch(value) else None

    challenge_cookie = cfg.cookie + "_google"

    @routes.post("/google/challenge")
    def challenge(request: Request) -> JSONResponse:
        if not valid_origin(request):
            return error("csrf", 403)
        audience = client_id()
        if not audience:
            return reply({"enabled": False})
        with pool.begin() as db:
            ip = request.client.host if request.client else "unknown"
            if throttle(db, "google-init:" + ip, 30):
                return error("limited", 429)
            secret = token_urlsafe(32)
            nonce = digest(secret)
            db.execute(text("DELETE FROM google_challenges WHERE expires_at <= now()"))
            db.execute(
                text("""
                INSERT INTO google_challenges VALUES (:nonce,now()+interval '10 minutes')
            """),
                {"nonce": nonce},
            )
        response = reply({"enabled": True, "clientId": audience, "nonce": nonce})
        response.set_cookie(
            challenge_cookie,
            secret,
            max_age=600,
            httponly=True,
            secure=cfg.secure,
            samesite="strict",
            path="/",
        )
        return response

    @routes.post("/google/login")
    def sign_in_google(request: Request, body: GoogleCredential) -> JSONResponse:
        audience = client_id()
        if not audience:
            return error("googleDisabled", 503)
        nonce = digest(request.cookies.get(challenge_cookie, ""))
        with pool.begin() as db:
            if not valid_origin(request):
                audit(db, "csrf", False)
                return error("csrf", 403)
            ip = request.client.host if request.client else "unknown"
            if throttle(db, "ip:" + ip, 30):
                audit(db, "limit", False)
                return error("limited", 429)
            consumed = db.execute(
                text("""
                DELETE FROM google_challenges WHERE digest=:nonce AND expires_at>now()
                RETURNING digest
            """),
                {"nonce": nonce},
            ).scalar_one_or_none()
            if not consumed:
                audit(db, "google", False)
                return error("googleInvalid", 401)
        # Do not hold a pooled database connection during certificate retrieval.
        try:
            claims = google_login.verified_claims(body.credential.get_secret_value(), audience)
        except google_login.VerificationUnavailable:
            return error("googleUnavailable", 503)
        with pool.begin() as db:
            actor_id = google_login.google_actor(db, claims, nonce)
            audit(db, "google", actor_id is not None, actor_id)
            if not actor_id:
                return error("googleInvalid", 401)
            response = issue_session(db, request, actor_id)
            response.delete_cookie(
                challenge_cookie, secure=cfg.secure, httponly=True, samesite="strict"
            )
            return response

    @routes.post("/logout")
    def logout(request: Request) -> JSONResponse:
        with pool.begin() as db:
            token = cookie(request)
            actor = identify(db, token)
            if not actor:
                return error("session", 401)
            if not valid_origin(request) or not compare_digest(
                request.headers.get("x-csrf-token", "").encode(), csrf(token).encode()
            ):
                audit(db, "csrf", False, actor.id)
                return error("csrf", 403)
            db.execute(text("DELETE FROM sessions WHERE digest=:key"), {"key": digest(token)})
            audit(db, "logout", True, actor.id)
            response = reply({"ok": True})
            response.delete_cookie(
                cfg.cookie, path="/", secure=cfg.secure, httponly=True, samesite="strict"
            )
            return response

    @routes.get("/session")
    def session(request: Request) -> JSONResponse:
        token = cookie(request)
        if not token:
            return error("session", 401)
        with pool.begin() as db:
            return session_payload(db, token)

    @routes.post("/tenants/{tenant_id}/sites")
    def write_site(request: Request, tenant_id: UUID, body: sites.Command) -> Response:
        with pool.begin() as db:
            token = cookie(request)
            actor = identify(db, token)
            if not actor:
                return error("session", 401)
            role = scope(db, tenant_id)
            event = "siteReview" if isinstance(body, sites.Decision) else "siteWrite"
            if not valid_origin(request) or not compare_digest(
                request.headers.get("x-csrf-token", "").encode(), csrf(token).encode()
            ):
                audit(db, "csrf", False, actor.id, tenant_id if role else None, role)
                return error("csrf", 403)
            if not role or "siteWrite" not in PERMISSIONS[role]:
                audit(db, event, False, actor.id, tenant_id if role else None, role)
                return error("denied", 403)
            if throttle(db, "actor:" + str(actor.id), 120) or throttle(
                db, "tenant:" + str(tenant_id), 600
            ):
                audit(db, "limit", False, actor.id, tenant_id, role)
                return error("limited", 429)
            if cfg.processing_paused:
                audit(db, event, False, actor.id, tenant_id, role)
                return error("sitePaused", 503)
            result = sites.change(db, tenant_id, actor.id, body)
            audit(db, event, result is not None, actor.id, tenant_id, role)
            if not result:
                return error("siteConflict", 409)
            return reply({"id": str(result)}, 201)

    def spatial(
        request: Request,
        tenant_id: UUID,
        operation: gis.Command | gis.Search | gis.Filters,
        tile_coords: tuple[int, int, int] | None = None,
    ) -> Response:
        writing = not isinstance(operation, gis.Filters)
        permission = "gisWrite" if writing else "gis"
        event = "gisReview" if isinstance(operation, gis.Review) else permission
        with pool.begin() as db:
            token = cookie(request)
            actor = identify(db, token)
            if not actor:
                return error("session", 401)
            role = scope(db, tenant_id)
            if not role or permission not in PERMISSIONS[role]:
                audit(db, event, False, actor.id, tenant_id if role else None, role)
                return error("denied", 403)
            if writing and (
                not valid_origin(request)
                or not compare_digest(
                    request.headers.get("x-csrf-token", "").encode(), csrf(token).encode()
                )
            ):
                audit(db, "csrf", False, actor.id, tenant_id, role)
                return error("csrf", 403)
            if throttle(db, "actor:" + str(actor.id), 120) or throttle(
                db, "tenant:" + str(tenant_id), 600
            ):
                audit(db, "limit", False, actor.id, tenant_id, role)
                return error("limited", 429)
            if writing and cfg.processing_paused:
                audit(db, event, False, actor.id, tenant_id, role)
                return error("gisPaused", 503)
            try:
                with db.begin_nested():
                    db.execute(text("SET LOCAL statement_timeout='5s'"))
                    if isinstance(operation, gis.Search):
                        result: Response = reply(gis.browse(db, actor.id, operation))
                    elif isinstance(operation, gis.Filters):
                        assert tile_coords is not None
                        result = Response(
                            gis.tile(db, operation, *tile_coords),
                            media_type="application/vnd.mapbox-vector-tile",
                            headers={"Cache-Control": "private, no-store"},
                        )
                    else:
                        changed = gis.change(db, tenant_id, operation)
                        if changed is None:
                            result = error("gisConflict", 409)
                        else:
                            result = reply(
                                changed,
                                201 if isinstance(operation, (gis.Create, gis.Revise)) else 200,
                            )
            except DBAPIError as exc:
                state = getattr(exc.orig, "sqlstate", None)
                if state == "42501":
                    result = error("denied", 403)
                elif state in {"23505", "23503", "40001"}:
                    result = error("gisConflict", 409)
                elif state == "23514":
                    reason = getattr(getattr(exc.orig, "diag", None), "message_primary", "")
                    if reason == "block_overlap":
                        result = error("gisOverlap", 409)
                    elif reason in {"outside_estate", "estate_excludes_block"}:
                        result = error("gisOutside", 409)
                    else:
                        result = error("gisInvalid", 422)
                elif state in {"57014", "55P03", "40P01"}:
                    result = error("fieldLoadError", 503)
                else:
                    raise
            # Avoid writing one audit row per successful tile request.
            if tile_coords is None or result.status_code >= 400:
                audit(db, event, result.status_code < 400, actor.id, tenant_id, role)
            return result

    @routes.get("/tenants/{tenant_id}/gis/imagery")
    def block_imagery(
        request: Request,
        tenant_id: UUID,
        block: UUID,
        revision: Annotated[int, Query(gt=0, le=9223372036854775807)],
    ) -> Response:
        with pool.begin() as db:
            actor = identify(db, cookie(request))
            if not actor:
                return error("session", 401)
            role = scope(db, tenant_id)
            if not role or "gis" not in PERMISSIONS[role]:
                audit(db, "gis", False, actor.id, tenant_id if role else None, role)
                return error("denied", 403)
            if throttle(db, "actor:" + str(actor.id), 120) or throttle(
                db, "tenant:" + str(tenant_id), 600
            ):
                return error("limited", 429)
            result = imagery.series(db, tenant_id, block, revision)
            audit(db, "gis", result is not None, actor.id, tenant_id, role)
            return reply(result) if result is not None else error("denied", 403)

    @routes.get("/tenants/{tenant_id}/gis")
    def boundaries(
        request: Request, tenant_id: UUID, params: Annotated[gis.Search, Query()]
    ) -> Response:
        return spatial(request, tenant_id, params)

    @routes.get("/tenants/{tenant_id}/gis/tiles/{z}/{x}/{y}.mvt")
    def boundary_tile(
        request: Request,
        tenant_id: UUID,
        z: int,
        x: int,
        y: int,
        filters: Annotated[gis.Filters, Query()],
    ) -> Response:
        if not (0 <= z <= 22 and 0 <= x < 2**z and 0 <= y < 2**z):
            return error("gisInvalid", 422)
        return spatial(request, tenant_id, filters, (z, x, y))

    @routes.post("/tenants/{tenant_id}/gis")
    def write_boundary(
        request: Request, tenant_id: UUID, body: Annotated[gis.Command, Depends(boundary_input)]
    ) -> Response:
        return spatial(request, tenant_id, body)

    @routes.post("/tenants/{tenant_id}/members")
    def add_member(request: Request, tenant_id: UUID, body: GmailMember) -> Response:
        with pool.begin() as db:
            token = cookie(request)
            actor = identify(db, token)
            if not actor:
                return error("session", 401)
            role = scope(db, tenant_id)
            if role != "admin":
                audit(db, "memberAdd", False, actor.id, tenant_id if role else None, role)
                return error("denied", 403)
            if not valid_origin(request) or not compare_digest(
                request.headers.get("x-csrf-token", "").encode(), csrf(token).encode()
            ):
                audit(db, "csrf", False, actor.id, tenant_id, role)
                return error("csrf", 403)
            if cfg.processing_paused:
                audit(db, "memberAdd", False, actor.id, tenant_id, role)
                return error("memberPaused", 503)
            if throttle(db, "member:" + str(actor.id), 10):
                audit(db, "limit", False, actor.id, tenant_id, role)
                return error("limited", 429)
            added = db.scalar(
                text("SELECT public.add_gmail_auditor(:email)"), {"email": body.email.lower()}
            )
            audit(db, "memberAdd", bool(added), actor.id, tenant_id, role)
            if not added:
                return error("memberUnavailable", 409)
            return reply({"email": body.email.lower(), "role": "auditor"}, 201)

    @routes.get("/tenants/{tenant_id}/{action}")
    def read(request: Request, tenant_id: UUID, action: str) -> Response:
        with pool.begin() as db:
            actor = identify(db, cookie(request))
            if not actor:
                audit(db, "access", False)
                return error("session", 401)
            role = scope(db, tenant_id)
            if throttle(db, "actor:" + str(actor.id), 120) or (
                role and throttle(db, "tenant:" + str(tenant_id), 600)
            ):
                audit(db, "limit", False, actor.id, tenant_id if role else None, role)
                return error("limited", 429)
            weather_read = action in {"weatherSummary", "weatherData", "weatherExport"}
            known = (
                action
                if weather_read
                or action in {"workspace", "members", "audit", "sites", "siteExport"}
                else "access"
            )
            allowed = role is not None and known != "access" and action in PERMISSIONS.get(role, ())
            if allowed and action in {"sites", "siteExport"}:
                target = request.query_params.get("site")
                try:
                    sid = UUID(target) if target else None
                except ValueError:
                    return error("invalid", 422)
                if action == "sites":
                    page = sites.browse(db, actor.id, request.query_params.get("province", ""), sid)
                    audit(db, action, page is not None, actor.id, tenant_id, role)
                    if page is None:
                        return error("denied", 403)
                    doc = page["profile"]
                    available = not cfg.processing_paused
                    if doc and cfg.processing_paused and role and "siteExport" in PERMISSIONS[role]:
                        available = bool(
                            db.scalar(
                                text("SELECT 1 FROM saved_exports WHERE cache_key=:k"),
                                dict(k=digest(f"sites:{doc['id']}:{doc['version']}")),
                            )
                        )
                    return reply(
                        {**page, "paused": cfg.processing_paused, "exportReady": available}
                    )
                doc = sites.profile(db, sid, actor.id) if sid else None
                if not doc:
                    audit(db, action, False, actor.id, tenant_id, role)
                    return error("denied", 403)
                if request.query_params.get("version", doc["version"]) != doc["version"]:
                    audit(db, action, False, actor.id, tenant_id, role)
                    return error("siteConflict", 409)
                site_zip = stored_zip(
                    db,
                    tenant_id,
                    f"sites:{sid}:{doc['version']}",
                    cfg.processing_paused,
                    lambda: sites.archive(doc),
                )
                audit(db, action, site_zip is not None, actor.id, tenant_id, role)
                if site_zip is None:
                    return error("sitePaused", 503)
                return Response(
                    site_zip,
                    media_type="application/zip",
                    headers={
                        "Cache-Control": "no-store",
                        "Content-Disposition": f'attachment; filename="{doc["code"]}.zip"',
                    },
                )
            if weather_read and allowed:
                codes = sites.points(db)
                code = request.query_params.get("province") or (codes[0] if codes else "")
                allowed = code in codes
            audit(db, known, allowed, actor.id, tenant_id if role else None, role)
            if not allowed:
                return error("denied", 403)
            if weather_read:
                try:
                    head = db.execute(
                        text("""
                        SELECT p.snapshot,h.runs FROM weather_heads h
                        JOIN weather_publications p USING(province,version)
                        WHERE h.province=:code
                    """),
                        {"code": code},
                    ).first()
                    summary = action == "weatherSummary"
                    data = (
                        weather.snapshot_view(head.snapshot, code, summary, head.runs)
                        if head
                        else weather.dataset(cfg.weather_dir, code, summary=summary)
                    )
                except (OSError, ValueError, KeyError):
                    return error("fieldLoadError", 503)
                if action != "weatherExport":
                    data.pop("firstSeen", None)
                    return reply(data)
                query = request.query_params
                if not data.get("version") or query.get("version") != data["version"]:
                    return error("weatherUpdated", 409)
                try:
                    start, end = query.get("start", ""), query.get("end", "")
                    key = f"weather:{code}:{data['version']}:{start}:{end}"
                    trace = data.get("availabilityVersion", data.get("run", "legacy"))

                    def build_weather() -> bytes:
                        return weather.make_archive(data, start, end, folder=cfg.weather_dir / code)

                    archive = stored_zip(
                        db,
                        tenant_id,
                        f"v2:{trace}:{key}",
                        cfg.processing_paused,
                        build_weather,
                    )
                    if archive is None and cfg.processing_paused:
                        # Previously downloaded v1 packages remain readable during a pause.
                        archive = stored_zip(db, tenant_id, key, True, build_weather)
                    if archive is None:
                        return error("sitePaused", 503)
                except ValueError:
                    return error("invalid", 422)
                except (OSError, KeyError):
                    return error("fieldLoadError", 503)
                return Response(
                    archive,
                    media_type="application/zip",
                    headers={
                        "Cache-Control": "no-store",
                        "Content-Disposition": f'attachment; filename="plantiq-weather-{code}.zip"',
                    },
                )
            return read_data(db, action)

    app.include_router(routes)
    return app


def read_data(db: Connection, action: str) -> JSONResponse:
    if action == "workspace":
        row = db.execute(
            text("""
            SELECT name, ST_X(center) AS longitude, ST_Y(center) AS latitude FROM tenants
        """)
        ).one()
        return reply(dict(row._mapping))
    if action == "members":
        rows = db.execute(text("SELECT * FROM workspace_members() ORDER BY email"))
        return reply([dict(row._mapping) for row in rows])
    if action == "audit":
        events = db.execute(
            text("""
            SELECT happened_at,actor_role,action,allowed FROM audit_events
            ORDER BY id DESC LIMIT 30
        """)
        )
        return reply(
            [
                dict(
                    time=r.happened_at.isoformat(),
                    role=r.actor_role,
                    action=r.action,
                    allowed=r.allowed,
                )
                for r in events
            ]
        )
    return error("denied", 403)

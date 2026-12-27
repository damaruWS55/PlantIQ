# Phase 1 handoff · 27 December 2026

**Status** — Local foundation implemented. The live Nebius smoke test remains blocked on authorized access. CI is defined and has not run on GitHub. No production deployment, Phase 2 work, commit or push was performed during implementation.

## What runs

- Next.js 16.5.3, React 19.3.1, Tailwind 4 and next-intl 4 on Node 24.24.0. Locale switching keeps the active tab, organization and session. A locale cookie persists across reloads. Indonesia is the default locale and dates use Asia/Jakarta.
- FastAPI, SQLAlchemy 2, psycopg and Alembic on isolated Python 3.12.14. The existing system installations were left in place. Portable PostgreSQL 17.12 and PostGIS 3.7 run on loopback port 55432. The local demo and automated tests use separate databases.
- [Pilot identity and access matrix](../adr/004-pilot-identity.md) with three roles across Lampung and Bengkulu. The demo admin has different permissions in each organization. Its coordinates are illustrative city reference points. There are no operational measurements.
- Argon2id password checks, opaque 30-minute server-side sessions, token rotation, exact-origin and custom-header login checks, session-bound CSRF on logout, session revocation, per-minute request counters and validation errors without submitted values. Browser cookies are HttpOnly and SameSite Strict. HTTPS enables Secure and the __Host- prefix. Plain HTTP is restricted by configuration to loopback origins.
- Tenant views, role-dependent member and audit tabs, signed-in workspace details and localized errors. Application writes are limited to access/session state, counters and audit events. No self-service enrollment or role editor.
- [Local launch and clean setup](../../README.md), [CI workflow](../../.github/workflows/ci.yml) and [commit walkthrough](commit-guide.md).

## Checks on this workstation

**Google and layout revision, 27 December 2026** — 23 backend tests and four Playwright tests passed after migration 0002, replacing the earlier counts below. The first teardown correctly refused to downgrade with a Google-only fixture present. The test suite now clears its disposable identities before downgrade. The local demo was upgraded in place. Verified invitation enforcement, subject binding, nonce expiry and replay denial, Google-only password rejection, disabled accounts and fallback to local login. The Google verifier and browser SDK were simulated. A live Google sign-in still requires a [Web client and local invitation](google-sign-in.md). The rebuilt web app passed desktop centering and illustration coverage checks at 1897 × 943, 1440 × 900, 1366 × 768 and 1024 × 768. The login caption now names only Indonesia. Tenant names remain unchanged.

| Check | Result |
| --- | --- |
| Fresh Python environment and lock validation | uv sync and uv lock --check passed. Ruff lint, Ruff formatting check and strict mypy passed. |
| Backend tests | 21 passed with pytest, including nine provider-policy cases. One deprecation warning for Starlette TestClient using httpx. |
| Database migration and geometry | On plantiq_test, upgrade to head, downgrade to base, upgrade again and final downgrade passed. Verified SRID-constrained point through ST_X and ST_Y. Test setup refuses a non-loopback or non-test database. |
| Permission matrix | Six user/tenant combinations × four operations. All 7 allowed and 17 denied outcomes matched, with denial counts verified. Also checked missing scope on a reused connection, direct tenant mismatch, unauthorized directory access, revoked membership, disabled identity and forbidden audit deletion. |
| Session controls | Failed credentials, origin, input validation, rotation, expiry, logout CSRF, HTTPS cookie attributes and rate-limit breach passed. |
| Web quality | Fresh npm ci from the lockfile in a separate directory, TypeScript, ESLint and production Next build passed. npm audit --omit=dev reported zero known production-package findings at check time. |
| Browser | Two Playwright tests passed using installed Chrome. Checked dictionary keys, failed and successful login, role changes, directory, audit view, all three locales, localized date, number and IDR values, sign-out and reload. Inspected 1440 × 900 and 390 × 844 renders. |
| Competition | Direct destination and forbidden fallback validation, missing key, timeout and redirect rejection, and synthetic success passed with MockTransport. No real inference was attempted. |

## Boundaries and follow-up

1. Keep the demo isolated. Database credentials and the generated demo password are under ignored .local on this workstation. Restrict access to that folder. The demo accounts share a fixture password. Real users need individual credentials or enterprise identity with stronger authentication, recovery, operator-approved storage and monitoring.
2. The local proxy connects from a shared loopback address. Review trusted proxy identity before deployment. Refresh rechecks access and a denied request clears the workspace. No privileged business action is implemented. The test suite exercises local paths, not production load or a full security audit.
3. ESLint 9.39.5 emits an end-of-support warning. The installed React, JSX accessibility and import plugins declare ESLint compatibility only through 9. Revisit them together. Review the Starlette test transport deprecation before upgrading.
4. The entrant owns the live Nebius authorization, selected model and usage budget. Engineering must capture a sanitized direct response ID and model/usage evidence after approval. No runtime competition compliance claim yet. See [the matrix](../hackathon/compliance.md).
5. Review the patch before committing. Request explicit approval before Phase 2. The next data work needs permitted source samples, an agreed target and provenance policy.

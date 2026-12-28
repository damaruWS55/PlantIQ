# Changelog

## Unreleased

- Added a README setup guide for installing the pinned frontend and backend dependencies on a fresh workstation.

## 2026-12-28 · Recovery browser test

- Verify that resending a code clears the previous value before testing password validation.

## 2026-12-28 · Header alignment and roadmap

- Centered the theme icon, flag, country code and chevron and kept their positions stable across languages. Added a browser regression test for desktop and mobile.
- Reserved Phase 2 for UI/UX and frontend work, deferred its implementation and shifted the previous phases 2–11 to 3–12. Updated dependencies, risk reviews, setup recommendations and competition checkpoints.

## 2026-12-28 · Phase 1 workspace and recovery

- Aligned workspace and header margins, added persistent dark and light themes, and paired local flag artwork with country codes in the language control.
- Added optional [Gmail delivery for local password recovery](docs/phases/password-recovery.md), migration 0003, throttling, single-use challenges and server-side session revocation. Google-only identities remain separate.
- Added browser and database regression checks. Live delivery remains pending sender and recipient setup.

## 2026-12-27 · Phase 1 login revision

- Added optional Google Identity Services sign-in, explicit demo analyst invitations and a [Web client setup guide](docs/phases/google-sign-in.md).
- Centered the desktop login form and headings, extended the landscape across its panel and simplified the location caption to Indonesia.

## 2026-12-27 · Phase 1 foundation

- Added a Next.js workspace, three locale catalogs, a FastAPI backend and isolated dependency locks.
- Added PostgreSQL/PostGIS migrations, a synthetic demo, scoped role checks, session controls, throttling and an append-only application audit trail.
- Added profile validation for direct Token Factory calls, API and browser tests, CI configuration and Windows launch instructions.
- Recorded [test results and outstanding work](docs/phases/phase-1.md) and a [commit walkthrough](docs/phases/commit-guide.md).

## 2026-12-27 · Phase 0 migration

- Inspected the empty workspace and initialized local Git metadata with the existing Git defaults. No remote or commit.
- Preserved approved requirements and documented module ownership, agent boundaries, architecture decisions, security, phased acceptance, evaluation and deployment options.
- Reviewed Devpost rules, pricing, runtime support and data rights. Recorded public API probes and remaining verification gaps in the [Phase 0 evidence log](docs/testing/phase-0.md).
- Left application development, dependencies, licensing, publication, account actions and infrastructure provisioning pending.

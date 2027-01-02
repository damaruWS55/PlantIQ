# Changelog

## Unreleased

- The GIS map now opens on the selected province even when no approved boundaries are available. The reset control restores that area. With approved estates the map still fits the filtered features.

- Added revision 0009 and private per-block Sentinel-2 and Landsat previews for NDVI, EVI, NDMI and NDWI. The map uses the most recent scene with at least 80% clear area and can show the latest coverage mask. The four pilot blocks use public observations on simulated boundaries. Recurring processing remains off pending reliable quota measurements.

- Added migration 0008 and an admin-only Gmail form for read-only Auditor membership in the current organization. No email is sent. Existing roles, disabled accounts and local passwords are preserved.

- Moved the web and API functions to Singapore. Anonymous visitors see the sign-in form immediately. A successful sign-in includes the first workspace. Boundary reviews skip unnecessary history reads and show the reason and feature code in a confirmation dialog. Aligned phone controls and marked required fields across the app.

- Published the Phase 4 API and web client to the existing Vercel Hobby projects. Added a boundary review queue with a map, overlap checks, decision reasons and history. Submitted six synthetic boundaries across Lampung and Bengkulu for independent review on Neon.

- Added the responsive OpenLayers map with a standard OpenStreetMap basemap, tenant and province filters, approved block selection, on-device measurements, and draft creation from drawing, GeoJSON or KML. The existing simulated plans remain available separately.

- Applied Alembic 0007 to the local demo and Neon after a tested encrypted application data backup. Added tenant-scoped estate and block endpoints for GeoJSON editing, independent review, revision history, viewport searches, overlaps and vector tiles on the Phase 4 branch.

- Recorded [52 Phase 4 GIS decisions](docs/phases/phase-4.md) covering boundary revisions, imagery retention, free quotas, terrain, vegetation, roads, water, map controls, cartography and on-device exports, with proposed checks for Lampung and Bengkulu.

- Added separate UTC first-seen times for rainfall and temperature to weather ZIPs. Repeated loads preserve unchanged values' timestamps, and corrections update only the affected variable.

- Added the Docker Compose demo and a persistent Prefect schedule. Transient morning failures receive one delayed retry per affected weather point. The QA report separates manual work and retries from the six scheduled slots.

- Added tenant-scoped candidate sites, shared weather point access, synthetic observations, independent source review with history and versioned profile ZIPs. Added a local processing pause, bounded export retention and a disposable PostgreSQL restore drill.

- Started the [Phase 3 local weather preview](docs/phases/phase-3.md). Added a NASA POWER backfill, seeded simulations, incremental validation, versioned Parquet snapshots, scoped access and ZIP exports. Overview and Data now show localized weather history, gaps and run details. Automated hosting and the Docker runtime remain unverified.

- Remember per-block vegetation, color and per-estate layer choices in browser storage for each account and organization. Keep the plan usable when storage fails. Added localized alert search by title or block and a [15-module frontend coverage review](docs/phases/frontend-coverage.md).

- Moved the organization and province selectors above the data on Overview, Blocks and Alerts. Estate previews now open one enlarged simulated map with per-block vegetation and color choices, zoom, separate contour intervals, four road classes and a watercourse layer before drilling into individual blocks.

- Aligned the compact desktop sidebar and header menu in one 76 px column with equal 16 px side margins and separated the Map title from the filters and responsive estate grid.

- Revised Phase 2 with a collapsible sidebar, mobile navigation drawer, provincial area chart, selectable estate diagrams and a more compact sign-in screen. The diagrams use fictional shapes.

- Added the Phase 2 workspace with nationwide province selection, synthetic block and alert registers, responsive navigation, filters and read-only review.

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

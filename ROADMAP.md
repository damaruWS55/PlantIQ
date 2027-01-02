# Implementation roadmap

**Roadmap revision, 28 December 2026.** Phases 0 and 1 retain their original scope. Phase 2 is reserved for UI/UX and frontend work. The former phases 2 through 11 move to phases 3 through 12.

Phase 0 is documentation only. Every subsequent phase needs explicit owner approval before work starts. The numbers below are proposed acceptance targets, never measured results. Preserve evidence by revision in docs/phases/ with environment, commands, counts, failures, limitations and outstanding approvals. Repeat affected regression tests after changes. A blocked live check stays open.

## Phase 0 · Requirements, research and architecture validation

**Inputs** — Approved migration brief, local workspace and public sources.

**Work** — Inspect environment, validate stack and ownership, assess data and competition constraints, design evaluation, estimate costs and record decisions.

**Exit** — Six requested root documents and all six documentation areas present. Trace 15 modules, 11 agents, three locales, eight external source families and the 12 phases in the original discovery plan. The revised plan has 13 phases. Check links, table structure, estimate arithmetic and status wording. Record external evidence and gaps in the [handoff](docs/phases/phase-0.md).

## Phase 1 · Repository foundation, database, authentication and internationalization

**Status** — [Local implementation and test evidence](docs/phases/phase-1.md). Live Nebius access remains pending. The owner approved the Phase 2 frontend scope separately.

**Depends on** — P0 handoff, owner approval and a viable supported toolchain. Choose an identity integration appropriate to the pilot.

**Work** — Establish web and API packages, isolated locks, lint, types, CI and a real PostgreSQL/PostGIS test path. Introduce tenant membership, deny-by-default permissions, audit, secure session lifecycle, translation catalogs and a shared localized shell. Define provider configuration validation independently from the future agent graph.

**Exit**

- Pass a clean install, production web build, API tests, geometry round trip and migration up/down/up on disposable infrastructure.
- Exercise two tenants and at least three roles. Deny 100% of unauthorized matrix cases including direct IDs, reused connections, revoked membership and missing scope. Record audit effects. Test login, logout, expiry, CSRF and a rate-limit breach.
- Zero missing or extra translation keys across all three locales. Switch language without losing route or authorized scope. Validate number, currency, date and localized error fixtures.
- Reject every forbidden hackathon endpoint and fallback in transport tests. Attempt the first approved live request when access exists. Record live success or an explicit blocked status and owner for follow-up.

## Phase 2 · UI/UX and frontend only

**Status** — Owner-approved frontend scope. See the [Phase 2 handoff](docs/phases/phase-2.md) for decisions and verification.

**Depends on** — The P1 session, tenant selector, role permissions, locale catalogs and theme settings. Use the [module catalog](docs/architecture/system.md) to map user tasks to screens.

**Work** — Build a localized journey from Overview to schematic estate maps, Blocks, Alerts and read-only review. Reserve geographic boundaries and spatial queries for Phase 4. Use a shared selector covering all Indonesian provinces and a labelled synthetic portfolio with examples across several islands. Reuse P1 endpoints for existing functions. Cover empty, loading, error and restricted states. Document the expected fields and interactions for later integrations.

**Boundary** — Keep the API, database, ingestion, models and external integrations unchanged. No operational writes, approvals or dispatches. A prototype cannot satisfy a later integration or field-validation gate.

**Exit**

- Demonstrate the overview, drill-down and return journey with keyboard and pointer. Check visible focus, readable contrast and no page-level horizontal overflow at 320, 768 and 1440 px in both themes and all three locales.
- Exercise the three P1 roles across the two demo organizations. Verify that organization changes clear prior selections and that restricted controls remain unavailable. Preserve the existing sign-in, recovery and sign-out tests.
- Pass frontend lint, type checking, production build and browser tests. Record screenshots, unresolved design issues, fixture labels and the screen-to-data mapping in the phase handoff.

## Phase 3 · Data engineering and automated ingestion

**Status** — Local build in progress on `phase-3/data-engineering`. The [Phase 3 plan](docs/phases/phase-3.md) records the initial 19 decisions and [six completion decisions](docs/phases/phase-3.md#phase-3-completion-decisions). The [Docker and Prefect demo](docs/phases/phase-3.md#docker-and-prefect) runs locally. Hosting, external deployment and the three-day QA observation are pending.

**Depends on** — P1 scope enforcement, P2 screen-to-data mapping, rights ledger, sample area, units and a permitted source. Define the crop, production target and horizon before building crop-specific features.

**Work** — Build scheduled Prefect ingestion for one public feed and a seeded synthetic ledger. Establish Bronze/Silver/Gold, lineage, schema compatibility, quarantine, incremental updates, backfill and a published warehouse snapshot.

**Exit**

- Run a scheduled load and one bounded backfill covering both provinces. Replaying the same partition twice yields equal normalized digests and zero duplicate business keys.
- Reject seeded bad units, missing rights, malformed schema and duplicate IDs with counted reasons. Reconcile accepted plus quarantined records to input.
- Trace every published sample to its source, rights, revision, acquisition, availability time and origin label. Simulate partial failure and prove the previous snapshot remains usable.

## Phase 4 · Geospatial intelligence and plantation management

**Status** — Revisions 0007 through 0009 are installed locally and on Neon. The API and OpenLayers client support boundary submission and independent review. Admins can add Gmail accounts as Auditors per organization. Four simulated blocks have public Sentinel-2 and Landsat observations for NDVI, EVI, NDMI and NDWI. Independent boundary decisions, automated processing with verified quotas, thematic layers and additional acceptance checks remain open. See [Phase 4 decisions and verification](docs/phases/phase-4.md).

**Depends on** — Versioned geometry policy, P3 snapshots, authorized scenes and cloud-quality thresholds.

**Work** — Add estate and block revisions, STAC discovery, COG processing, vector tiles, exact spatial filters and map/table synchronization. Add weather, land-use and vegetation layers. Recheck Nebius structured output with a public or synthetic evidence packet.

**Exit**

- For both pilot areas verify boundary edits, invalid polygon rejection, CRS round trip and authorized tiles. Match area reference fixtures within 1% and independently computed NDVI, EVI and NDMI within 0.0001 on valid test pixels.
- Exercise zero denominator, cloud, nodata and insufficient coverage. No invalid values presented as healthy observations. Map and table return identical selected block IDs. No tenant leakage through cached tiles or object links.
- Record the live structured schema check, model ID and usage if authorized. Escalate unresolved access before relying on a hosted demonstration.

## Phase 5 · Operational analytics and production forecasting

**Depends on** — P4 aligned features, explicit prediction cutoff, outcome definition and independent ground truth for any field claim.

**Work** — Build field observation review, agronomy alerts, production distribution and spatial risk views. Register datasets, naive baseline, regression or forecasting challenger, intervals and model cards. Add classification, clustering and anomaly experiments where labels or a validation task justify them.

**Exit**

- Reconcile block, estate and period totals exactly at defined precision. Suppress unsupported spatial or temporal joins. Pass future-feature and group-overlap tests.
- Reproduce the baseline and challenger on frozen splits and report sample counts, errors, intervals, regional breakdown and limitations under the [evaluation plan](docs/testing/strategy.md). Record a promotion or rejection decision.
- With synthetic-only labels, demonstrate pipeline behavior and mark field evaluation blocked. Do not promote a model for real operations without the field gate.

## Phase 6 · Supply chain, logistics and inventory

**Depends on** — P5 supply distributions, consistent physical units, demand and capacity definitions.

**Work** — Connect order requirements to lot movements, stock balances, route feasibility, vehicle limits and proposed dispatches. Keep approval-dependent writes disabled until reviewed.

**Exit** — Test normal demand, shortage, blocked route, capacity breach and duplicate delivery. For each lot, opening stock plus receipts less dispatches and recorded losses equals closing stock. Zero negative stock or double booking across concurrent reservations. Replaying a movement causes zero additional movement.

## Phase 7 · Financial intelligence and sustainability

**Depends on** — P6 reconciled quantities, scoped price books, accounting convention and versioned environmental factors.

**Work** — Separate booked, forecast and simulated values. Calculate cost, revenue, margin, operational exposure and factor-based impact. Attach units, reference period and emissions boundary to each comparison.

**Exit** — Reconcile at least three independently calculated cases to declared currency precision and environmental rounding. Detect transport double-counting, inconsistent currencies and missing factors. No missing factor becomes zero. Every displayed amount traces to quantity, price or factor revision and scenario state.

## Phase 8 · Multi-agent AI and RAG

**Depends on** — P1 provider controls, P3–7 authorized tools, permitted corpus and scoped checkpoint storage.

**Work** — Implement the [11 roles](docs/architecture/contracts.md), hybrid retrieval, structured answers, supervisor branching, validation and review. Test real Nebius inference in the competition profile before marking it usable.

Use an explicitly labelled contract fixture for Optimization Agent tests until P9 provides solver results. Repeat those tests with the solver in P9. Keep the optimizer unavailable to real decisions in the interim.

**Exit** — Exercise every role and all locales. Pass the retrieval, groundedness, isolation and injection suite. Demonstrate one parallel join, a timeout, a malformed response, abstention, interrupted review and idempotent resume. Record successful direct Nebius runtime evidence with zero third-party inference calls. If access is blocked, the competition gate remains open.

## Phase 9 · Multi-objective optimization and stochastic simulation

**Depends on** — Cost, production, capacity, environmental and risk definitions. Confirm hard constraints and decision ranges with the operator.

**Work** — Express production and profit maximization plus operating cost, transport cost, environmental impact and risk minimization. Keep transport separate from other costs. Compare a baseline, alternatives, sensitivities and Pareto choices using common random draws.

**Exit** — Match a tiny enumerated reference frontier, reject an infeasible instance and independently validate every hard constraint. Compare at least three scenarios. Reproduce a seeded run within the declared tolerance, report uncertainty and convergence, and return an explicit incomplete status on solver timeout. No automatic dispatch.

## Phase 10 · Enterprise integration and end-to-end workflows

**Depends on** — Stable module contracts, scenario output, approval and audit controls.

**Work** — Join all modules in the [review workflow](docs/architecture/system.md). Add multilingual reports with stable identifiers and drill-down. Verify cross-role handoff and replay.

**Exit** — Trace all 15 module IDs on the accepted route. Run accept and reject paths for two tenants in three locales (12 journeys). Approval produces exactly one authorized effect. Rejection, expiry, changed inputs and duplicate resume produce zero extra effects. Reconcile executive view, report, audit and source snapshot.

## Phase 11 · Nebius integration, scientific evaluation, security and QA

**Depends on** — Earlier direct-inference evidence, frozen release candidate, representative fixtures and declared hardware.

**Work** — Recheck rules, actual compute placement, fallback behavior and usage. Run independent reproduction, threat review, performance, accessibility, recovery and failure tests. Review each proposed impact claim.

**Exit** — Meet the [QA release criteria](docs/testing/strategy.md) or record a failed gate. Require zero unresolved critical/high security issues, zero isolation failures and a timed restore. Repeat key results from locked inputs and publish only claims supported by the evidence. Record the release revision, known limitations and all open field validations.

## Phase 12 · Deployment, documentation, portfolio and submission

**Depends on** — P11 release evidence, rights and budget clearance and explicit authorization for each external action.

**Work** — Prepare the operator guide, reproducibility package, English setup and test instructions, licensed public assets, demo, portfolio narrative, narration and submission packet. Deploy only after approval.

**Exit** — An independent tester can run the documented revision from a clean environment. Verify rollback, demo uptime plan, license visibility, public links and video under 180 seconds. Close every applicable [matrix row](docs/hackathon/compliance.md) with dated evidence. Record a submission receipt only after authorized submission. Keep access working through judging.

## Scheduling rule

The competition has a fixed date. The phase plan has no measured velocity yet. Review progress after P1, P2 and P4, prioritize the linked decision workflow within each approved phase and reassess by 15 February 2027. A narrower entry needs an explicit scope decision. Never compress evaluation claims to meet the deadline.

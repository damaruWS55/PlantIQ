# System and module boundaries

**Assessment.** The approved architecture is coherent for a pilot if each fact has one owner and expensive work runs outside request handlers. The main integration risks are duplicate orchestration, inconsistent data copies, tenant leakage and hackathon routing. [Decision records](../adr/README.md) explain the controls. No runtime compatibility or throughput has yet been demonstrated.

## Proposed monorepo

Only the Markdown documentation and local Git metadata exist in Phase 0. Add these paths when their first implementation is approved.

```text
apps/
  web/                 Next.js workspace, localized routes, components, browser tests
  backend/
    src/plantiq/
      api/             HTTP entry point, authentication, dependency wiring
      modules/         domain packages listed below, including AI graphs
      workers/         job entry point using the same domain packages
      platform/        database sessions, object store, telemetry, provider clients
    migrations/        one ordered Alembic history
    tests/             unit, policy and database integration suites
pipelines/             Prefect flows and source adapters calling backend services
analytics/             warehouse transforms, features, experiments, model specifications
contracts/             exported OpenAPI, dataset schemas and event compatibility fixtures
locales/               shared, namespaced id-ID, en-US and zh-CN catalogs
tests/                 cross-module scenarios, approved small fixtures and evaluation specs
infra/                 Compose profiles and deployment definitions
docs/                  architecture, ADRs, research, hackathon, testing and phase reports
.github/workflows/     CI when authorized
```

One Python project with optional groups and one web package suffice initially. Generate web clients from the backend contract. CI checks for drift. Store datasets, weights and run artifacts outside Git. Keep notebooks exploratory and promote repeatable transforms into tested functions.

## Execution paths

1. The web client sends a locale, authenticated request and selected tenant. The API checks membership, derives scope and dispatches a typed use case. UI visibility alone grants no access.
2. A module owns its writes, invariants and migrations. It exposes typed commands and queries. Other modules consume those interfaces or published read models. Reject circular imports and cross-module table writes in review and tests.
3. Commit domain changes, audit evidence and any durable job intent together. A worker leases pending work, applies an idempotency key, records retries and quarantines exhausted jobs. Reauthorize at execution. No distributed transaction is assumed.
4. Prefect schedules repeatable data flows, backfills and promotion. Workers execute bounded tasks. LangGraph coordinates one decision conversation. Each has one retry owner per operation and propagates the same correlation ID.
5. Serve current operational state from PostGIS and versioned aggregates from Gold. Reports pin the snapshot and expose its age. The executive view cannot change underlying data.

## Ownership and integration

| ID | Module and accountable role | Owns | Consumes → publishes |
| --- | --- | --- | --- |
| M01 | Executive Intelligence · executive | Decision overview and drill-down | Gold KPIs, approved scenarios, risks → linked review views |
| M02 | Plantation Management · estate manager | Estates, blocks, crop cycles, effective boundary revisions | Tenant, validated geometry → block and season references |
| M03 | Geospatial Intelligence · GIS analyst | Scene index, raster derivatives, tile and spatial query contracts | Block versions, imagery, weather → coverage, zonal features, maps |
| M04 | Agronomy Intelligence · agronomist | Field observations, vegetation interpretation and alert review | Spatial features, inspections → quality flags and agronomic signals |
| M05 | Production Forecasting · analyst | Prediction vintages, model references, intervals | Approved features and harvest labels → supply distributions |
| M06 | Supply Chain Intelligence · planner | Orders, demand and allocation proposals | Forecasts, stock and capacity → fulfillment requirements |
| M07 | Inventory and Logistics · dispatcher | Stock movements, vehicles, routes and dispatch capacity | Orders, approved movements → available stock and transport constraints |
| M08 | Financial Intelligence · controller | Price books, cost rules and margin calculation | Volumes, rates, route costs → comparable financial outcomes |
| M09 | Sustainability and ESG · sustainability lead | Factors, boundaries and indicator calculation | Activity, land cover, factor versions → impact estimates with scope |
| M10 | Risk Intelligence · risk analyst | Risk definitions, thresholds and exposure register | Quality, weather and supply evidence → risk constraints and warnings |
| M11 | Scenario Simulation · planner | Immutable assumptions, seeds and simulated outcomes | Baseline, exposures, cost and impact functions → outcome distributions |
| M12 | Multi-Objective Optimization · planner | Feasibility, solver record and candidate frontier | Scenario constraints and objectives → alternatives for review |
| M13 | Multi-Agent AI Workspace · authorized operator | Conversation state, attributed explanations, proposal drafts | Permitted module queries → evidence-linked recommendations |
| M14 | Reporting and Audit · auditor | Report versions, audit read access and evidence manifests | Decision events, snapshots and locale → consistent exports and timeline |
| M15 | Administration and Governance · tenant administrator | Memberships, permissions, approval policy and decision receipts | Identity, scoped proposal and approver → authority or denial |

Roles are illustrative. A tenant administrator does not automatically have financial approval rights. Each module appends audit events through a common restricted writer. Only the owning operational module may apply an authorized change.

## Workflow to test

Start with M15 scopes and M02 block revisions. M03 and M04 produce coverage-qualified features for M05 and M10. M06 reads M07 availability and proposes a plan. M08 and M09 price the alternatives and quantify impact. M11 evaluates uncertainty and M12 returns feasible trade-offs. M13 explains a selected plan, M15 records the decision and M07 applies any authorized movement exactly once. M14 records the evidence and M01 displays the result. Rejection preserves the previous inventory and financial state.

## Interaction contract

Keep tenant, region, block, time window, scenario version and locale consistent across map, table, chart and report. A selection changes all linked views. Preserve filters on language switch. Show provenance, freshness, units and uncertainty beside values. Provide keyboard navigation, visible focus, text equivalents and a non-color-only legend. Distinguish unavailable, stale, zero, denied and loading states. Narrow screens retain the review and rejection controls.

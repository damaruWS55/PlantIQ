# PlantIQ frontend coverage review

The [approved migration record](../../PROJECT_CONTEXT.md), original product brief sections 4, 8 and 11, [module catalog](../architecture/system.md) and [phase gates](../../ROADMAP.md) define this review. No separate PRD was found in the checkout. The [Phase 2 handoff](phase-2.md) records verification and limits.

## Phase 2 acceptance

The local preview covers the approved read-only journey. A tester can sign in, change the organization and province, inspect priority alerts and province totals, select an estate, review a block and open a related alert. Blocks and Alerts offer independent search and filters. The block list is a keyboard-accessible alternative to selecting a parcel. Demo geography and field values are synthetic. The administration screens use existing permission-scoped Phase 1 reads.

| Area | Evidence in apps/web | Remaining verification |
| --- | --- | --- |
| Login, recovery, theme, locale, access | app/portal.tsx and tests/access.spec.ts | Real provider exchange and mail delivery require configured credentials and a live test. |
| Navigation, charts, tables, filters, details | app/field-workspace.tsx and tests/field-workspace.spec.ts | Test with real operators and physical devices. Check the full screen-reader journey. |
| Estate plans and preferences | app/estate-map.tsx, app/legend.ts and tests/field-workspace.spec.ts | Validate real geometry, freshness and coverage after authorized data exists. |
| Responsive design and localization | app/tokens.css, app/field-workspace.css and the three root locale catalogs | Repeat contrast, keyboard, locale and overflow checks on each added screen. |

## Product backlog by module

A preview indicates an existing screen that demonstrates part of the module. A pending module has no dedicated screen. No row implies completed operational integration. Phase numbers describe dependencies and planned work, not authorization to start.

| ID | Current frontend | Missing user workflow | Planned phase |
| --- | --- | --- | --- |
| M01 Executive intelligence | Preview of priorities, area chart and totals | Drill into versioned KPIs, risks and approved alternatives | 5–10 |
| M02 Plantation management | Estate and block lists, detail and simulated land cover | Manage crop cycles and effective-dated boundary revisions | 4 |
| M03 Geospatial intelligence | Schematic plans, block selection and configurable layers | Select real boundaries, synchronize spatial filters and tables, inspect imagery, NDVI, EVI, NDMI, weather, land use and quality masks | 4–5 |
| M04 Agronomy | Alert review, evidence label and read-only checklist | Review field observations and source quality against actual measurements | 5 |
| M05 Forecasting | Pending | Inspect forecasts by period, model revision, interval and baseline | 5 |
| M06 Supply chain | Pending | Review orders, demand and allocation shortages | 6 |
| M07 Inventory and logistics | Pending | Reconcile lots, vehicles, feasible routes and dispatch capacity | 6 |
| M08 Finance | Pending | Trace prices, costs, margins and exposure across booked and simulated values | 7 |
| M09 Sustainability | Pending | Compare environmental impacts with factor revisions, units and accounting boundaries | 7 |
| M10 Risk | Priority alerts only | Inspect spatial exposure and thresholds with supporting evidence | 5–7 |
| M11 Scenarios | Pending | Compare assumptions, sensitivities and outcome distributions | 9 |
| M12 Optimization | Pending | Review feasibility, constraints and Pareto alternatives | 9 |
| M13 AI workspace | Pending | Ask a question, inspect multilingual citations, review uncertainty and hand a proposal to a human | 8–10 |
| M14 Reporting and audit | Permission-scoped access history | Trace decision events, export localized reports and inspect evidence manifests | 10 |
| M15 Administration | Organization switching and role-dependent member directory | Review approval authority, policy decisions and receipts across roles | 10 |

## Next frontend dependencies

1. Phase 3 needs stable tenant and block identifiers, source timestamps, quality flags and snapshot revisions so the UI can distinguish missing, stale and unavailable observations.
2. Phase 4 needs matching selections in maps and tables, provenance and an accessible way to inspect data gaps. A schematic road or contour must never be interpreted as surveyed data.
3. Later phases need role-specific evidence, explicit human review and empty or blocked states. The release gate also needs performance, accessibility, security and recovery evidence. No operational approval, dispatch or automated land-use decision is available in the preview.

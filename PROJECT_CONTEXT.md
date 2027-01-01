# Migration record

The owner approved the product and architectural direction in the discovery session and transferred it on 27 December 2026. The original workspace was empty. The decisions below are requirements. Specific versions, service sizes, role names, test thresholds and the demonstration sequence in linked plans are proposals unless explicitly approved.

## Purpose and scope

PlantIQ is an integrated industrial decision workspace for Indonesian plantation and agribusiness teams. The product covers Indonesia. Lampung and Bengkulu are the initial demo organizations. The Phase 2 frontend offers nationwide province selection with labelled synthetic records in selected provinces. Deliver a functional enterprise MVP across the full supply chain, sustainability and finance. Support reproducible research, a credible professional portfolio and an international hackathon entry. Evaluate usefulness through traceable decisions and measured outcomes.

The [module catalog](docs/architecture/system.md) defines all 15 required capabilities. Each must exchange real inputs or outputs in at least one tested end-to-end workflow. A narrower hackathon demonstration does not change MVP acceptance.

## Approved design

- Multi-role, multi-tenant-ready platform with RBAC, tenant isolation, authentication, audit, secret handling, input validation, rate limits, prompt defenses, backup and recovery. High-impact actions require human control.
- Modular monolith with background workers. Hybrid cloud and self-hosted deployment. Prefect schedules hybrid ingestion, validation, alignment, feature production and replay.
- Real-world and explicitly labelled synthetic data. Bronze, Silver and Gold layers spanning a data lake, PostgreSQL/PostGIS and analytical warehouse. Track provenance, schema, versions, rights, lineage and quality.
- Vector tiles, Cloud Optimized GeoTIFF (COG) and dynamic spatial queries for boundaries, imagery, NDVI, EVI, NDMI, vegetation health, land use, weather, production and spatial risk.
- Advanced data science with an MLOps lifecycle, statistical and spatial inference, time series, regression, classification, clustering, anomalies, remote sensing, predictive and prescriptive analytics, explanations and uncertainty.
- Multi-objective optimization with stochastic simulation, sensitivity, scenarios and Pareto comparisons. Maximize production and profit. Minimize operating cost, transport cost, environmental impact and operational risk.
- LangGraph supervisor, bounded parallel specialists, validation, retrieval and human review. Keep multi-provider routing and fallback for regular deployments and a separate constrained Nebius profile. See the [11 agent responsibilities](docs/architecture/contracts.md).
- A desktop-first responsive, accessible workspace with linked maps, tables, charts, dashboards and reports. Use consistent design tokens, keyboard navigation, useful empty and stale states, a table alternative to map selection and meaningful units. Avoid decorative gradients, generic dashboard filler and invented metrics.
- Centralized Indonesian (id-ID), English (en-US) and Simplified Chinese (zh-CN) dictionaries, switching and locale-aware dates, numbers, units and currency. Preserve source precision, evidence and identifiers across AI answers and reports.

## Scope controls

Use the [technology assessment](docs/research/environment.md) to choose a minimal compatible stack phase by phase. The proposed tools are candidates. Keep architecture changes explicit, maintenance costs visible and evaluation reproducible. The [roadmap](ROADMAP.md) separates build gates from evidence gates. A synthetic workflow can prove integration while field effectiveness remains unverified.

The [Phase 3 plan](docs/phases/phase-3.md) selects oil palm site screening and a zero-cost development budget. Field boundaries, private data rights, measured throughput and operator identity remain open. Follow the [original handoff](docs/phases/phase-0.md) for unresolved field gates.

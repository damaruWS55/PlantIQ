# ADR 002 · Data ownership and spatial delivery

2026-12-27 · Approved architecture, proposed pilot implementation

**Context.** Current operational state, large raster archives and reproducible historical analytics need different access patterns. Duplicating mutable facts across them creates inconsistent decisions.

**Decision.** PostGIS owns operational facts and boundaries. Object storage holds immutable source assets and partitioned revisions. A Gold warehouse publishes versioned analytical facts and dimensions, initially using Parquet and a controlled DuckDB build. Deliver vectors as tiles, raster windows from COGs and exact queries through authorized endpoints.

**Consequences.** Reports must expose snapshot age and lineage. Batch publication needs atomic manifests and reconciliation. Test replay and restore together. Evaluate a dedicated warehouse engine if concurrent reads or refresh targets fail after partition tuning.

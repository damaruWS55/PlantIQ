# Data, decision and AI contracts

## From incoming records to a reproducible decision

| Layer | Contents and grain | Publish rule |
| --- | --- | --- |
| Bronze · immutable lake | Raw response or file per authorized source, retrieval and partition. Capture failed requests separately. | Record tenant or explicit public scope, source locator without credentials, license record, retrieval time, content digest, schema and source revision. Restrict retention to permitted terms. |
| Silver · validated lake and operational references | Typed observations by block revision, time and variable. Scene assets by footprint and acquisition. Operational truth stays in PostGIS. | Validate units, keys, CRS, time basis, spatial joins, null handling and quality. Quarantine with reason counts. Never guess missing units. |
| Gold · analytical warehouse | Versioned facts for block-period production, route-day movements, scenario outcomes and model vintages. Dimensions include crop, geography, time and source. | Reconcile aggregates to Silver. Publish a manifest atomically only after tests. Record snapshot ID, transformation version, parent IDs and watermark. Retain the last good version on failure. |

Start with partitioned Parquet and DuckDB for controlled batch builds of the analytical warehouse. Serve tenant-filtered published results through the backend. A shared writable DuckDB file across API processes is excluded. Migrate warehouse compute when measured concurrency or refresh targets require it.

- Keep source origin (observed, remote sensing, reanalysis, forecast, synthetic), processing status and synthetic ancestry separate. A derived result with both real and synthetic parents is mixed. Carry flags into charts, AI citations, exports and evaluation. Unknown origin blocks publication.
- Deduplicate by source, scope, partition, source revision and digest. Reruns cannot double-count. Version incompatible schemas, backfill into a new snapshot and compare before switching the pointer. Validate partially delivered partitions and late corrections.
- Record valid time, observed or issued time, first availability and ingestion in UTC with the original time basis. Use Asia/Jakarta for pilot business dates. A daily UTC aggregate cannot simply be relabelled as a local day. Use only evidence available at the decision cutoff.
- Store versioned geometry with explicit CRS and longitude/latitude order. Use suitable local projected or geodesic calculations for area and distance. Test zone boundaries and invalid polygons. Use PostGIS spatial indexes and [ST_AsMVT](https://postgis.net/docs/ST_AsMVT.html) for bounded vector layers, COG windows and overviews for rasters and exact server-side queries for decisions.
- Preserve sensor-specific scales, offsets, quality masks and effective pixel size. After masking clouds, shadow and nodata, compute NDVI from NIR and red, NDMI from NIR and SWIR and EVI from NIR, red and blue with documented coefficients. Align bands first, guard zero denominators and report valid-area fraction. Suppress low-coverage values. Never infer legal land status from imagery.

## Agent graph

The approved LangGraph design uses a supervisor, parallel read-only branches, a validation barrier and human review. The normal profile routes by task, data policy, locale, availability and cost. Retry only safe operations within a shared budget, then try a permitted fallback with equivalent output validation. The [hackathon profile](../hackathon/compliance.md) restricts all hosted inference to direct Token Factory calls.

| Agent | Allowed evidence and tools | Structured result |
| --- | --- | --- |
| Supervisor | Authorized request, scope, tool registry and budget | Task plan, selected branches, stop reason |
| Geospatial | Scene catalog, quality masks and zonal query | Block revision, indicator, coverage, acquisition and provenance |
| Agronomy | Field observations and qualified indicators | Hypothesis, conflicting signals and field check |
| Forecasting | Approved forecast service and evaluation record | Horizon, vintage, interval and limitations |
| Supply Chain | Read-only orders, stock and capacity | Shortfall or bottleneck with units |
| Financial | Versioned price and cost calculator | Currency, assumptions and reconciled margin |
| Sustainability | Activity and approved factor registry | Indicator, unit, scope and missing factors |
| Optimization | Bounded scenario and solver services | Feasible choices, constraints, objective values and solver status |
| Research | Tenant-filtered retrieval and permitted public search | Attributed passages, dates, relevance and usage rights |
| Validation | Schema, evidence, policy and deterministic calculation checks | Accept, request correction or abstain with reasons |
| Reporting | Validated findings, decision receipt and report templates | Localized draft with evidence manifest and decision state |

Use a common envelope with run ID, server-derived tenant and actor, locale, task, snapshot, as-of time, typed findings, units, source IDs, uncertainty, warnings, approval requirement and status. No free-form tool name, arbitrary SQL or user-controlled tool endpoint. Hybrid retrieval combines lexical and embedding results after access filtering. Record retrieval and prompt versions. Missing evidence triggers abstention or a data request.

Proposed initial bounds per turn are three concurrent branches, eight tool calls, one correction, a 45-second deadline and a configured token and spend ceiling. Stop on the first limit. Long simulations return a scoped job ID. Disclose incomplete branches. Do not treat a model's confidence as statistical uncertainty.

## Review and execution

1. Validate evidence against the immutable snapshot, recompute numeric claims, reject unsupported citations and render a localized draft. Tools cannot grant permissions.
2. For consequential decisions persist a pending proposal with scope, typed action, inputs, digest, requester, expiry and before/after impact. Pause via a [durable LangGraph interrupt](https://docs.langchain.com/oss/python/langgraph/interrupts). Never perform a write before a resumable pause.
3. A separate authorized reviewer may reject or approve the exact version. Recheck role, tenant, expiry, digest, inventory and price versions on resume. Any change invalidates approval.
4. The domain service records the receipt, idempotency key, resulting state and audit event transactionally. A replay returns the prior outcome. External integrations need their own delivery receipt and reconciliation before retry.

Reports and AI answers use the requested locale with stable numeric values, dates, source identifiers and decision state. Translation cannot change an approved payload. Currency formatting never implies FX conversion.

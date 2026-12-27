# Phase 0 evidence log

27 December 2026 · Windows host · public, unauthenticated reads only. No application, credentials, paid service or persisted datasets were needed.

## Local observations

- PowerShell location and hidden-file enumeration reported D:\PlantIQ and zero initial entries. Git status and root discovery both failed because no repository existed. After local Git initialization, status reported no commits on master and no remotes.
- PowerShell command lookup, system inventory, free-space sampling, version commands, WSL listing, NVIDIA device inventory and Python package metadata produced the [environment snapshot](../research/environment.md). These checks do not demonstrate package compatibility.
- Windows time zone conversion from Pacific Standard Time to SE Asia Standard Time for the four opening, closing and judging timestamps produced the [WIB schedule](../hackathon/compliance.md). The conversion includes daylight saving.

## Public API observations

Two illustrative points near the provincial capitals were selected for availability checks. They are not actual estate locations or evidence of spatial completeness. Coordinates are longitude then latitude. No imagery was downloaded.

| Probe | Lampung (105.25, -5.43) | Bengkulu (102.27, -3.80) |
| --- | --- | --- |
| POWER daily point | HTTP 200 JSON, T2M field, UTC header | HTTP 200 JSON, T2M field, UTC header |
| CDSE STAC | HTTP 200, S2B_MSIL2A_20240127T031009_N0510_R075_T48MWV_20240127T055947 | HTTP 200, S2B_MSIL2A_20240130T031959_N0510_R118_T47MRR_20240130T061134 |
| USGS STAC | HTTP 200, LC09_L2SP_123064_20240127_20240128_02_T2_SR | HTTP 200, LC09_L2SP_125063_20240125_20240126_02_T1_SR |

Reproduction parameters for read-only GET requests follow. Catalog order may change. Verify presence, dates and geometry before using any scene.

- [POWER daily point](https://power.larc.nasa.gov/docs/services/api/temporal/daily/) at `https://power.larc.nasa.gov/api/temporal/daily/point` with the stated longitude and latitude, parameters=T2M, community=AG, start=20240101, end=20240102, format=JSON and time-standard=UTC.
- `https://stac.dataspace.copernicus.eu/v1/search` with collections=sentinel-2-l2a and `https://landsatlook.usgs.gov/stac-server/search` with collections=landsat-c2l2-sr. Both used limit=1, datetime=2024-01-01T00:00:00Z/2024-01-31T23:59:59Z and bbox=105.24,-5.44,105.26,-5.42 or 102.26,-3.81,102.28,-3.79.
- `GET https://api.tokenfactory.nebius.com/v1/models` without authorization returned HTTP 401 JSON. The endpoint responded. No account, model availability for an account, authenticated inference, quota or deployment was verified.

The [source inventory](../research/sources.md) covers documentation-only checks for the other sources. No BPS key, BMKG integration, CDS download, farm label, field validation, model evaluation, security test, load test or end-to-end run was attempted.

## Documentation validation

Passed on 27 December 2026 using an in-memory Python check with markdown-it-py 4.2.0, decimal arithmetic and Git inventory. The check created no project scripts or application dependencies.

- Parsed 20 UTF-8 Markdown files with one top-level heading each. All six required root files and six documentation areas were present. All 20 files were reachable from README.md. All 61 local link targets resolved and 19 tables had consistent column counts. The 44 distinct HTTPS references were inventoried, without an automated uptime check of every external URL.
- Counted 12 sequential phase headings, 15 numbered module rows, 11 agent rows, three locale identifiers, eight public source rows and 18 numbered risks. Reviewed the architecture, proposed targets, open gates and test limitations separately.
- Recomputed the three monthly resource subtotals from quantities and unit rates using decimal arithmetic. Results matched USD 24.08, 109.88 and 239.02.
- Compared untracked Git paths against the document inventory and checked the index. Only the 20 Markdown files were present outside Git metadata. Nothing was staged or committed.

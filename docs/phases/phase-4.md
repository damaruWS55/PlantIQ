# Phase 4 · Geospatial intelligence and plantation management

Spatial database work started on `phase-4/geospatial-intelligence`. The decisions below apply to the national workspace. Run the first acceptance checks in Lampung and Bengkulu. The [Phase 3 weather observation](phase-3.md#hosted-weather-refresh) continues independently.

## Decisions and acceptance checks

| Decision | Expected behavior | How to verify |
| --- | --- | --- |
| 1. Boundary input | Draw an estate or block on the map or import GeoJSON or KML. Keep example boundaries labelled as simulated until verified geometry is available. | Draw and import equivalent polygons. Compare coordinates and area, reject invalid geometry and check the origin label after reload. |
| 2. Draft analysis | Show provisional area and vegetation results for a valid draft as data permits. Only independently approved revisions become team references. | Edit an approved boundary. Confirm the prior reference remains active until a different reviewer approves the draft. |
| 3. Review authority | Damar or a GIS reviewer designated for that organization can approve another person's revision. QA/QC can inspect the history. | Test self-approval, unauthorized access and cross-organization access through the API. Confirm an authorized approval records the revision, reviewer and time. |
| 4. Overlap | Highlight overlapping area between blocks of the same estate and show its size. Allow draft saves and block approval until corrected. | Test a positive-area overlap, a shared edge and a corrected draft. Recheck overlap at approval time. |
| 5. Image selection | Show the latest qualifying image and its capture date. Display the newest image's clear percentage and provide a control to inspect it. | Use a cloudy recent scene and a qualifying older one. Confirm the displayed dates and percentages follow the correct scenes. |
| 6. Clear coverage | Require at least 80% valid area per block for vegetation summaries. Exclude clouds, cloud shadows and missing data. | Test 79.99%, 80% and 80.01% before rounding. If no scene qualifies, show insufficient coverage and withhold the summary. |
| 7. Phone details | Tapping a block opens a bottom sheet with name, area, boundary status and image date. Expand it for vegetation, weather and road access. | Check collapsed and expanded states on a phone, including missing imagery and a provisional boundary. |
| 8. Map and list | After pan or zoom settles, refresh the list with all authorized blocks wholly or partially visible under the current filters. Selecting a row highlights its block. | Include a partially visible block and exclude an offscreen one. Compare map and list IDs after rapid movement, zoom, filter changes and organization switches. |

## Map client and field tools

Use a zero-cost setup without payment cards. [OpenLayers](https://openlayers.org/) is the selected client for this phase. It supports editing and the required interchange formats. The earlier [technology assessment](../research/environment.md) listed MapLibre GL JS as a candidate.

| Decision | Expected behavior | How to verify |
| --- | --- | --- |
| 9. GIS client | Use OpenLayers for drawing, vertex editing, GeoJSON and KML import on phones and desktops. | Edit the same test polygon with touch and mouse. Compare saved coordinates across both import formats. |
| 10. Basemap | Use standard OpenStreetMap raster tiles in both themes. Keep attribution visible and follow the [tile policy](https://operations.osmfoundation.org/policies/tiles/). Public service is best effort. | Check attribution with the bottom sheet open, browser caching and on-demand tile requests. Exclude bulk downloads and offline prefetch. |
| 11. Initial view | With all provinces selected, fit all authorized estates in one map. Cluster nearby markers and zoom to an estate's blocks on selection. | Test estates on separate islands, nearby markers and an organization switch. |
| 12. Phone controls | Place layers, measure and draw on the right. During drawing, show cancel, undo last vertex and finish at the bottom. | Check reachability on narrow screens and verify that undo retains earlier points and cancel discards the draft drawing. |
| 13. Layers | Initially show boundaries, block codes and estate roads. Offer major and minor contours, vegetation, weather and water sources in the legend. Persist preferences per user and organization. | Toggle each layer, reload and switch organizations and accounts. Check that each retains its own selections. |
| 14. Measurements | Label manual measurements as estimates. Show multi-segment length and perimeter in metres or kilometres and area in hectares. Clear measurements on tool close. | Measure a known path and polygon, verify units and values, then reopen the tool and confirm an empty overlay and unchanged block geometry. |

## Satellite imagery and topography

| Decision | Expected behavior | How to verify |
| --- | --- | --- |
| 15. Image sources | Prefer [Sentinel-2 Level-2A](https://registry.opendata.aws/sentinel-2-l2a-cogs/). Use [Landsat 8/9](https://www.usgs.gov/landsat-missions/landsat-data-access) when its qualifying scene is newer than the latest qualifying Sentinel-2 scene. Show source, acquisition date and resolution. | Compare scenes for the same block with different dates and clear fractions. Enforce the 80% rule for both sources and prefer Sentinel-2 on ties. |
| 16. Elevation | Label [Copernicus DEM GLO-30](https://registry.opendata.aws/copernicus-dem/) as an estimated surface that can include tree canopy. Allow imported survey elevation to replace it per estate after verification. | Import a survey for one estate. Confirm the active source changes only after verification and only there. |
| 17. Contours | Start GLO-30 display tests with 10 m minor and 50 m major vertical intervals. A GIS reviewer selects survey intervals based on source accuracy. | Check a known elevation ramp. Draw each 50 m line once as major. Verify the displayed interval follows the active source. |
| 18. Slope | Show median slope in percent and area in hectares by slope class. Tapping a class highlights it on the map. | Use a known slope fixture with missing cells. Confirm class areas sum to valid area and the highlighted cells match the selection. |
| 19. Trends | Plot both sources on one chart using distinct markers. Calculate changes only between observations from the same source. | Interleave two source series. Verify the first point of each has no change and subsequent changes skip the other series. |
| 20. Daily discovery | Check the catalog once daily. Process only relevant new imagery clipped to estate boundaries. Pause processing before reaching free limits. | Replay a catalog response, include an unrelated scene and simulate a near-limit budget. Check for duplicate work, unnecessary processing and loss of the last valid result. |

Before enabling daily jobs, verify card-free access for each delivery route and test compute, transfer and storage limits against decisions 51 and 52.

## Vegetation and land cover

Use the [2021 oil palm extent layer, Descals v1.2](https://zenodo.org/records/13379129) at 10 m as a historical reference. Class 0 represents other mapped cover. Check the raster mask, coverage and missing tiles separately before reporting areas. Keep unresolved coverage unknown.

| Decision | Expected behavior | How to verify |
| --- | --- | --- |
| 21. Vegetation view | Open the vegetation layer with NDVI selected. Allow switching to EVI and NDMI. Summarize all three in the block panel. | Switch indices on a phone. Check valid pixels against the roadmap tolerances and withhold summaries below the coverage threshold. |
| 22. Historical palm | Label mapped palm with its 2021 reference year, source and intersected area. Require dated field evidence and GIS reviewer approval for verified palm. | Check that historical overlap and high vegetation indices alone leave field verification pending. |
| 23. Mixed blocks | Show hectares and percentages of total block area for historical palm, other mapped cover and missing data. Selecting a category highlights its footprint. | In a 20 ha fixture with 12 ha of mapped palm, 6 ha of other cover and 2 ha missing, expect 60%, 30% and 10%. Check each highlight. |
| 24. Field evidence | Require survey date, surveyor, notes, inspected geometry and either a field photo or survey document. Limit verification to the approved footprint. | Test each missing requirement, both attachment options and a survey covering part of a block. |
| 25. Survey classes | Include oil palm, other crops, trees or forest, shrubs or grass, bare land, water and built-up areas. Mark unsurveyed areas separately. | Check all categories and preserve unsurveyed areas even when historical imagery covers the entire block. |
| 26. Comparison | Show the latest approved field class and survey date on the main map. Highlight differences with 2021 on demand in the comparison view. | Confirm approved bare land supersedes historical palm within the surveyed area. Retain the original map and exclude missing coverage from change claims. |

## Slope classes and road network

Use percent slope before rounding. Follow the [Ministry of Agriculture field guide](https://repository.pertanian.go.id/server/api/core/bitstreams/3c760cbd-804d-4458-9701-8d78771bbf60/content#page=40). Preserve [OpenStreetMap attribution and licensing](https://www.openstreetmap.org/copyright) for public roads. Keep internal survey drafts scoped to their organization.

| Phone group | Detailed slope classes |
| --- | --- |
| 0–8% | Flat (0 to <3%), gently sloping (3–8%) |
| >8–25% | Sloping (>8–15%), moderately steep (>15–25%) |
| >25% | Steep (>25–40%), very steep (>40–60%), extremely steep (>60%) |

| Decision | Expected behavior | How to verify |
| --- | --- | --- |
| 27. Slope legend | Start with three colors on phones. Tap a group to reveal its classes and hectares. Retain class highlighting. | Check values at and immediately around 3, 8, 15, 25, 40 and 60%. Assign each valid value exactly once. |
| 28. Partial coverage | Compute the median and class areas on measured terrain only. Hatch missing areas and show coverage as a percentage of the block. | For 16 measured hectares in a 20 ha block, expect 80% coverage and 4 ha hatched. With zero coverage, withhold the median. |
| 29. Road symbology | Color lines by function (estate, main or through road). Use line patterns for asphalt, other or unknown surface. Combine both filters. | Find an asphalt estate road with both filters. Confirm unknown surfaces remain distinguishable. |
| 30. Estate roads | Draw internal roads or import GeoJSON or KML. Show each segment's source. Require approval by a different GIS reviewer before using a draft as a team reference. | Check self-approval denial, cross-organization isolation and draft exclusion from published distances. |
| 31. Block distances | Show the shortest straight-line distance from the block boundary to each road function, with connector, source and explicit straight-line label. | Check a boundary crossing at zero distance, a known offset and an absent road class. Report missing distances as unavailable. |
| 32. Access | Keep the nearest road visible with its access status. For private or unknown access, also show the nearest alternative recorded as accessible when available. | Test a private nearest segment, an unknown one and a farther accessible alternative. Verify the case with no recorded alternative. |

## Rivers, drainage and water sources

Use open data and authorized internal surveys within the zero-cost, card-free budget. Keep [OpenStreetMap attribution](https://www.openstreetmap.org/copyright) visible for mapped water features.

| Decision | Expected behavior | How to verify |
| --- | --- | --- |
| 33. Water legend | Expand natural flows (rivers, streams), artificial channels (ditches, drains, irrigation) and sources or storage (springs, wells, ponds, lakes, reservoirs). Toggle individual types. | Select only rivers and ditches on a phone. Check the map and legend after reopening the panel. |
| 34. Survey input | Draw points, lines or areas or import GeoJSON/KML. Keep drafts internal to the organization. Require source, date and approval by a different GIS reviewer before team use. | Test each geometry, missing metadata, self-approval and isolation across organizations. Exclude drafts from shared distances. |
| 35. Block proximity | Show the nearest mapped feature in each group using straight-line distance from the block polygon. Tap to locate an intersecting feature or show the shortest connector to an external one. | Verify an internal ditch at 0 m, an external river at 80 m and a well at 150 m. A crossing also yields zero. An empty group has no distance. |
| 36. Seasonality | Show perennial, seasonal or unknown status with source and date when available. For a seasonal feature, show the nearest recorded perennial alternative when available. | Test a seasonal river with and without a perennial alternative. Keep unknown status explicit. |
| 37. Drain inspection | Draw arrows only for known flow directions. Show clear, blocked, damaged or uninspected status with inspection date and source when available. | Test known and unknown directions independently of line drawing order. Check each condition and missing inspection history. |
| 38. Drain follow-up | Highlight segments whose latest approved inspection reports blockage or damage. List them in affected block panels and expose a needs-inspection filter. | Include blocked and damaged segments. Exclude uninspected segments and pending reports. Clear the highlight after an approved inspection confirms recovery. |

## Legend, cartography and map exports

| Decision | Expected behavior | How to verify |
| --- | --- | --- |
| 39. Legend panel | Pair each layer switch with its symbol in a right panel on desktop and a collapsible bottom sheet on phones. | Toggle a layer, collapse the sheet and reopen it. Compare the switch and symbol with the map. |
| 40. Boundaries | Draw thick estate outlines, thin block outlines and dashed drafts. Add contrasting edges over imagery. | Inspect adjoining blocks and drafts over light and dark vegetation imagery. |
| 41. Water symbols | Use dark blue rivers and light blue artificial channels with double lines at close zoom. Use rings for wells, drops for springs and transparent blue fills for water bodies. | Compare waterways with nearby roads at two zoom levels. Match symbols to their legend entries. |
| 42. Layer styling | Offer a color palette, thin/medium/thick strokes, 0–100% transparency, live preview and a restore-defaults control. Preserve identifying shapes and line patterns. | Test both transparency limits, change colors and reset. Check that map and legend update together. |
| 43. Layer order | Support dragging and move-up/down buttons. Keep selected block outlines and drawing tools above the layers. Save order per user and organization. | Reorder by touch and keyboard, reload, switch accounts and organizations, then confirm the original order returns in its own context. |
| 44. Orientation | Keep a metric scale bar and compass visible. Long-press a point to view and copy latitude and longitude in decimal degrees. | Verify scale changes with zoom, compass orientation and coordinate order at a known point with the phone sheet open. |
| 45. Motion | Simplify labels and symbols while panning on phones. Restore detail when movement stops. Use a short block selection animation and respect reduced motion. | Pan repeatedly with several layers enabled. Check final detail and selection with reduced motion on and off. |
| 46. Exports | Generate PNG and PDF on the device without a paid service. Offer A4 and A3, portrait and landscape, and a notes field. Include title, active legend, scale, north arrow, date, sources, attribution and applicable simulation labels. | Check all eight format, size and orientation combinations. Verify scale against the exported extent, legibility of attribution and legend, and layout with empty and long notes. Test A3 on a phone. |

## Spatial revisions, imagery retention and free quotas

| Decision | Expected behavior | How to verify |
| --- | --- | --- |
| 47. Revision history | Keep the latest editable draft in PostGIS. Preserve every submitted geometry, including rejected versions, with its review history and decision reasons. | Save several edits, submit, reject and resubmit. Check that earlier submissions remain unchanged and editable saves update only the draft. |
| 48. Concurrent edits | Reject a stale save. Keep the editor's unsaved geometry on screen and overlay the latest saved boundary so the editor can adjust and retry. | Open one draft in two sessions. Save in the first, then the second. Verify both shapes remain available and a deliberate retry uses the current revision. |
| 49. Storage | Keep per-block numeric history, capture dates, sources and boundary revision references in PostGIS. Retain only the latest qualifying imagery clips and index maps in private, card-free storage. Reprocess older maps only when source data and quota permit. | Replace a clip and confirm historical measurements remain traceable. Test unavailable source data, denied cross-organization access and unavailable private storage. |
| 50. Mixed dates | Update each block independently within an estate. Keep the previous clear clip for a cloudy block. Label each block with its capture date and flag mixed dates on the map. | Publish a scene with 85% valid coverage for A and 75% for B. Confirm only A advances, B keeps its previous clip and both dates appear. |
| 51. Internal limits | Warn at 70% usage of any monitored free storage, compute or transfer allowance. Pause new imagery processing at 85% to reserve capacity for the app and weather. | Simulate each resource independently at 69%, 70%, 84% and 85%. Verify the most restrictive result governs processing. |
| 52. Missing quota data | Defer new imagery processing when a required quota is unavailable or its check fails. Show the reason and last check time. Recheck at the next daily run and serve the last map while readable. | Simulate an absent meter and a timeout. Verify no new processing, continued access to readable maps and a fresh quota check before resuming. |

Confirm a private storage provider and access to all required quota measurements before enabling automatic imagery updates. A permanently missing measurement keeps processing paused under decision 52.

## Implementation order

1. Version boundaries in PostGIS, validate geometry, and enforce review and overlap rules in the API.
2. Connect the map, viewport queries, list and mobile details to the same authorized revisions.
3. Verify imagery rights and availability before processing scenes. Test coverage and vegetation indices against independent fixtures.

## Local database verification · 2 January 2027

[Migration 0007](../../apps/backend/migrations/versions/0007_spatial_boundaries.py) introduces tenant-scoped estate and block identities, revisions and separately assigned GIS reviewers. Each block belongs to an estate in the same province. Optional candidate links must match organization and province. Geometry uses 2D EPSG:4326 multipolygons with a provisional 10,000-vertex limit. Areas use square metres on the spheroid. No polygons are inferred from weather points or illustrative drawings.

The HTTP client sends the version it read. The SQL update checks that version and increments it atomically. On HTTP 409, preserve the user's edits and reload the current geometry before retrying. One draft or submission can be open per feature. Contributors cannot review their own submission. Approvals use read-committed isolation and an estate-level transaction lock. Approved blocks must fit inside the approved estate. Shared edges are allowed. The security-invoker views `gis_current` and `gis_overlaps` expose current approvals and pending overlaps respectively.

- Python 3.12.14, PostgreSQL 17.12, PostGIS 3.7.0. From `apps/backend`, `python -m pytest -q --tb=short -x` against isolated local `plantiq_test` passed 45 tests including upgrade/downgrade/upgrade. The existing Starlette test client deprecation warning remains. Ruff lint and format checks passed on both changed Python files.
- Synthetic Bengkulu geometry checks covered area, EPSG:32748 round trip, invalid polygons, shared edges, overlap area, containment, stale edits, review restrictions and continued visibility of the last approval. Switching scope to Lampung hid the Bengkulu results.
- After a local custom-format backup and archive listing check, `python -m alembic upgrade 0007` advanced the local demo from 0005. The count and ordered content digest of all eight candidate profiles matched before and after. All three new tables enforce row security. The demo starts with zero GIS reviewers and zero approved geometries.

## Neon and boundary API · 2 January 2027 WIB

The shared Neon Free database ran PostgreSQL 18.7 and PostGIS 3.6.4. Before migration, a repeatable-read COPY snapshot captured the 17 application tables, two sequences and revision 0006. The compressed archive in the ignored local folder uses Windows user-scoped DPAPI encryption. Recovery requires the original Windows profile and the Alembic schema. The archive excludes server roles, grants and extension binaries.

The verification restored the archive into an isolated local database at 0006, compared all application rows, ran 0007 and repeated the comparison. The temporary database was removed. On Neon, `alembic upgrade 0007` preserved the contents of all 17 tables including four sites, 26 observations and two 365-day publications. All three GIS tables enforce row security. Read-only calls using the hosted application role returned empty geometry, overlap and tile results without tenant scope. The application role cannot assign reviewers.

### API contract

Use the session cookie with `/api/tenants/{tenant_id}/gis`. Admins and analysts can edit, auditors can read. Approval or rejection requires a separate GIS reviewer assignment and excludes contributors. Writes require the configured Origin, `X-PlantIQ: 1` and the session's `X-CSRF-Token`.

- GET returns a GeoJSON FeatureCollection. Default `view=current` shows approved boundaries. Use `view=open` for drafts and submissions, or `view=history&feature={uuid}` for revision history. Filter by `feature`, `featureType`, `province`, `estate` and `bbox=west,south,east,north`. Pass `nextBefore` as `before` for the next page. The default page size is 10 and the maximum is 20.
- GET with `view=overlaps&feature={uuid}` returns intersections with approved siblings, neighbor IDs and square metres. Pass `nextNeighbor` as `afterNeighbor` to continue.
- GET `/api/tenants/{tenant_id}/gis/tiles/{z}/{x}/{y}.mvt` returns the approved `boundaries` layer for zoom 0–22. Province, estate and feature type filters apply. Responses use private, no-store caching.
- POST accepts JSON up to 512 KiB. Geometry commands require a 2D GeoJSON Polygon or MultiPolygon in longitude/latitude order, closed rings, at most 10,000 vertices, a source and an origin of `synthetic`, `survey` or `public`. Responses include feature UUID, revision ID, version, state and square metres.

| POST kind | Fields in addition to kind |
| --- | --- |
| create | Geometry fields, featureType (estate or block), code, province, estate UUID for a block and optional site UUID |
| revise | Geometry fields, feature UUID and baseRevision of the latest closed revision |
| save | Geometry fields, feature, revision and version |
| submit | Feature UUID in the `feature` field, revision and version |
| review | Feature, revision, version, decision (approved or rejected) and reason |

### API verification

From `apps/backend` with the pipeline extra and the isolated local test database, `python -m pytest -q --tb=short -x` passed 47 tests in 70.67 seconds with one existing Starlette deprecation warning. Two simultaneous Lampung saves produced one HTTP 200 and one 409, with the winning geometry revision readable during a processing pause. Bengkulu tests covered review, rejection and resubmission, overlap queries, pagination, viewport intersection and private tile isolation. Ruff checks and formatting passed across 31 Python files. Strict mypy passed on 11 source modules. The three locale catalogs have matching keys.

Downgrading 0007 drops spatial history. Use disposable databases for downgrade tests.

## OpenLayers client · 2 January 2027 WIB

The Map screen loads OpenLayers 10.11.0 on demand. Accounts with GIS access start on the geographic map. The old simulated plans have a separate switch. A scope without approved boundaries shows the Indonesia basemap with an empty state. The client never invents boundaries from weather points or schematic plans.

- The pilot loads all approved GeoJSON pages for the active tenant and optional province. A scope change cancels in-flight reads and destroys the former map. After movement stops, the spatial index checks polygon intersections with the viewport. For large organizations, benchmark this approach against viewport queries and the existing vector tiles before expanding coverage.
- The map uses the [standard OpenStreetMap tile service](https://operations.osmfoundation.org/policies/tiles/) in both themes. It needs no key, billing account or card. The browser requests visible tiles directly with the site origin and ordinary HTTP caching. Tile coordinates disclose the viewed area to the provider. PlantIQ does not send the uploaded file or private boundary attributes to OSM. Keep visible attribution, avoid offline prefetch and expect occasional interruptions.
- The north-up view includes a metric scale, a fit control, estate clusters and block selection. Long press shows latitude then longitude. Only non-default layer visibility is stored locally per account and tenant. Manual path lengths, areas and perimeters are spherical estimates. Approved areas use the API value in square metres.
- GIS editors can draw or import a single WGS84 polygon or multipolygon, adjust vertices and explicitly save a draft with a source, origin and province or approved parent estate. Import reads a maximum of 512 KiB and 10,000 vertices. The server independently checks the serialized request size and geometry. Unsaved sketches disappear on navigation. Saving does not submit or approve a boundary.

Additional road, water, terrain and imagery layers, advanced styling, exports and remaining [roadmap exit criteria](../../ROADMAP.md#phase-4--geospatial-intelligence-and-plantation-management) are pending.

### Map verification

On Windows with Node 24.24.0, Next.js 16.5.3, Playwright 1.66.1 and Chrome 159, `npm run build`, `npm run lint` and `npm run typecheck` passed in `apps/web`. Next.js warned about multiple lockfiles. The unrelated root lockfile was left in place. With the local demo API and database, `npm test -- --reporter=list --timeout=50000` passed 28 tests in about one minute.

Seven map tests cover pagination, scoped preferences, changes of organization and province, clustered estate selection, block details, layout at 320, 390, 768, 1024 and 1440 CSS pixels, equivalent KML and GeoJSON previews, tile failure, coordinates, touch measurement, undo and explicit draft creation. The authenticated local demo returned HTTP 200 and a FeatureCollection through the web proxy. Populated boundaries and writes used intercepted test fixtures. No Neon writes or physical phone tests were performed.

A separate Chrome check with an empty boundary fixture used the real standard OSM endpoint at 1280 and 390 pixels. Sixteen tile responses succeeded across both layouts with a referrer present and no visible tile error. Scale and attribution remained visible. Automated tests intercept tile requests to avoid repeated public service traffic.

## Hosted boundary review · 2 January 2027 WIB

Under Map → Review, the queue reads `view=latest` for the newest revision per feature, including rejections. The GIS map continues to read only approved references. The detail view shows related boundaries, the previous approved reference where available, intersections with approved sibling blocks and a timestamped history. A decision requires a reason and a separate confirmation. Contributors cannot review their own work. The database rechecks the assigned reviewer, version, parent containment and sibling conflicts on every approval.

The owner authorized the existing Google administrator as the owner reviewer for both pilot tenants. A separate inactive system identity without credentials or memberships submitted the synthetic examples. The import was rehearsed locally inside a rolled-back transaction. A single guarded Neon transaction checked revision 0007, the unique common administrator, empty GIS tables, containment, positive area and absence of sibling overlaps. The six valid shapes are illustrative and have no survey or land ownership significance. No real site or weather point was converted into a boundary.

| Organization | Estate | Blocks | Status at release |
| --- | --- | --- | --- |
| Lampung | SIM-LPG-EST | SIM-LPG-01, SIM-LPG-02 | Submitted |
| Bengkulu | SIM-BKL-EST | SIM-BKL-01, SIM-BKL-02 | Submitted |

Review each estate first. Approval makes the estate available on the GIS map and enables decisions on its blocks. The synthetic origin remains visible after approval. A read-only check with the application database role returned three reviewable revisions per tenant, zero approved references and no overlapping approved siblings. Parent readiness was false for the four blocks. No review was performed on the owner's behalf.

### Release evidence

- Python 3.12, isolated local test database, `python -m pytest -q --tb=short -x` passed 47 tests in 78.05 seconds with one pre-existing Starlette deprecation warning. Ruff checks and formatting passed on the two changed Python files.
- Node 24.24.0, Next.js 16.5.3, Chrome 159 and Playwright 1.66.1. Build, lint and type checking passed. All 32 browser tests passed in 57 seconds. New browser fixtures covered parent gating, mandatory reasons, confirmation, rejection history, stale versions, submission, self-review and overlap restrictions at widths from 320 to 1440 pixels.
- The existing Hobby projects received API deployment `dpl_2KJjjM8BEYEXBzY3XJd6hE2QaHrp` and web deployment `dpl_4TCGwEWQL6veMwdX7XVyLsPtU2Nj` from isolated release folders. Both reached READY. No Git push accompanied this deployment. A later deployment from an older Git revision could replace this release.
- [Production](https://plantiq-web-alpha.vercel.app) returned 200. Anonymous session and GIS requests returned 401 through the web proxy. A separate 390-pixel Chrome run against the deployed frontend used intercepted session and API responses with the six Neon sample geometries. It showed both estate previews and three queue entries per organization. Physical device testing, Google sign-in as the owner and a live review decision remain unverified.

### January 2, 2027 · Login, mobile controls and Gmail access

The owner requested publication on the remote `phase-4` branch. API deployment `dpl_Bxadcpg9VwggwLVN1UUi4CW5VuNG` and web deployment `dpl_F2etXKKu9XygAnJQHwSeiPU9evyq` both reported READY with the single runtime region `sin1` on the existing Hobby projects. Neon remains in Singapore. No plan or payment changes were made.

- An anonymous page can display the form before hydration. Session validation stays on the API. Login returns the session and first authorized workspace in one response. Switching organizations fetches the selected workspace again. Initial revisions use the queue entry as their only history item. The review dialog requires confirmation and only reports success after the server acknowledges the decision.
- Revision 0008 adds a scoped database function for admins. The local demo used Alembic. Neon applied the upgrade SQL and revision update in one transaction guarded by the current version and target database. The two memberships and six GIS revisions were unchanged. The runtime role has execute permission without direct insert privileges on accounts or memberships.
- In Members, an admin confirms the primary Gmail address and current organization. Repeat for each organization. The grant is read-only Auditor access. The app sends no email and does not change existing roles, link password accounts or reactivate disabled accounts. The Google subject is bound on the first verified sign-in. There is no self-service revocation UI in this release.
- The live read-only check found six submitted revisions, zero approved map entries and zero GIS review events. The cause of the previously reported confirmation issue remains unknown. Review the two estates before their blocks. No decision was made on behalf of the owner.

### Verification and timing

Python 3.12 and isolated PostgreSQL tests passed with Ruff, mypy and `python -m pytest -q --tb=short -x` (48 passed, one Starlette deprecation warning). Node 24.24.0 with Next.js 16.5.3 passed build, lint and type checking. After an initial startup race, the final Chrome run with Playwright 1.66.1 passed all 34 tests in 54.1 seconds. Tests check shared control axes and gutters at 320, 360, 390, 412 and 430 px, mandatory review input, cancellation, tenant scope and a simulated Google identity. Production returned HTTP 200 for the homepage and 401 for anonymous session and GIS reads. Intercepted application responses in a separate 390 px production UI check verified both review queues, the required marker and the Gmail form. No real second Gmail account or physical phone was used.

Three consecutive anonymous navigations in a fresh Chrome context per build at 390 × 844 measured visibility from navigation start. Separate Node fetches measured the proxy API through response completion. All values are milliseconds.

| Measurement | Before | After |
| --- | --- | --- |
| Email input visible | 7804, 1282, 1216 | 775, 830, 174 |
| Google iframe visible | 9670, 3146, 3153 | 2641, 1648, 992 |
| Google challenge | 1629, 1648, 1650 | 340, 93, 87 |
| Anonymous session (401) | 884, 676, 523 | 788, 920, 71 |

The anonymous UI no longer calls the session endpoint. The samples include variable network and startup latency. They do not measure completed Google authentication or guarantee a response time. Next, verify owner-approved boundaries, then validate scene discovery, masks and per-block vegetation indices against the 80% coverage rule.

## Satellite preview on simulated boundaries · 2 January 2027

The pilot uses real public observations over synthetic polygons. A submitted synthetic block is visible in **Map → Review boundaries → Vegetation & water**. The main map uses current approved revisions. Each observation belongs to one organization, feature and immutable revision. A new revision cannot inherit the prior geometry's results. The endpoint requires a session and GIS permission. The API can read the imagery tables but cannot publish scenes.

### Sample and interpretation

We queried the [Planetary Computer STAC catalog](https://planetarycomputer.microsoft.com/catalog) and used [anonymous, short-lived access](https://planetarycomputer.microsoft.com/docs/concepts/sas/) to read only the required parts of public Cloud Optimized GeoTIFFs. The local run examined up to eight intersecting scenes from each collection per province. The oldest observation was 21 October 2026 in Bengkulu and 8 November in Lampung. This is a sample of the catalog. Dates below refer to the sample and use UTC.

| Block | Latest capture | Clear area | Selected capture | Clear area | NDVI |
| --- | --- | ---: | --- | ---: | ---: |
| SIM-LPG-01 | 27 Dec | 1.76% | Sentinel-2C, 17 Dec | 100.00% | 0.6174 |
| SIM-LPG-02 | 27 Dec | 0.00% | Sentinel-2C, 17 Dec | 99.36% | 0.5133 |
| SIM-BKL-01 | 30 Dec | 92.78% | Sentinel-2C, 30 Dec | 92.78% | 0.5764 |
| SIM-BKL-02 | 30 Dec | 27.90% | Landsat 8, 8 Dec | 100.00% | 0.8458 |

- Contains modified Copernicus Sentinel data (2026) and USGS/NASA Landsat Collection 2 Level 2 data. Sentinel-2 L2A uses [SCL classes](https://custom-scripts.sentinel-hub.com/custom-scripts/sentinel-2/scene-classification/) 4, 5 and 6. Landsat 8/9 masks [QA_PIXEL and QA_RADSAT](https://www.usgs.gov/landsat-missions/landsat-collection-2-quality-assessment-bands/) fill, dilated cloud, cirrus, cloud, shadow, snow, relevant band saturation and terrain occlusion.
- Apply STAC reflectance scales and offsets before computing NDVI (NIR minus red over their sum), EVI (2.5 × (NIR − red) / (NIR + 6 × red − 7.5 × blue + 1)), [NDMI](https://www.usgs.gov/landsat-missions/normalized-difference-moisture-index) (NIR minus SWIR1 over their sum) and McFeeters NDWI (green minus NIR over their sum). These values alone cannot confirm crop type, water availability or land suitability.
- Intersect each projected pixel with the block. Discard missing data and undefined ratios across all four metrics. Require at least 80% valid area before rounding. Weight means by valid area. The Sentinel grid is 10 m with nearest-neighbor 20 m SCL and SWIR1 inputs. Landsat uses 30 m. Only display colors clamp values to the interval from −1 to 1.
- Within a UTC day and collection, use the scene with the highest valid coverage. A tie between qualifying collections on the same day favors Sentinel-2. Trends compare observations within each collection only. The API returns up to 90 daily observations plus the most recent qualifying one if older. The map shows a quantized index preview or the most recent coverage mask. Raw scenes and historical image tiles are not retained in Neon.

### Daily processing prerequisites

The optional Prefect entry point is `python -m pipelines.scene_job --serve` from `apps/backend` with the locked `pipeline` extra. It checks at 02:20 UTC (09:20 WIB) on a running worker. It targets approved blocks with approved estates in provinces 17 and 18. The worker reads up to 16 candidates per collection and estate and skips known scene IDs for each revision. Limits are 100 blocks per run, 65,536 cells per block, 96 MiB of response bodies and 600 seconds per reader.

Use a dedicated non-owner, non-bypass login for each tenant. Set `PLANTIQ_IMAGERY_URL` using a direct session connection and `PLANTIQ_IMAGERY_TENANT` to the tenant UUID. An administrator must first register the principal and tenant in `gis_publishers` and grant schema usage, execution on `public.imagery_publisher(uuid)`, select on `gis_features`, `gis_revisions` and `gis_current`, select and insert plus column update on `gis_scenes.preview`, and select, insert and update on `gis_imagery_checks`. Never reuse a web credential or database owner.

`PLANTIQ_IMAGERY_METERS` must point to a trusted JSON file with a timezone-aware ISO timestamp in `checked` and nonnegative fractions in `storage`, `compute` and `transfer`. Include the projected job cost in each fraction. Warn at 70%, pause at 85% and skip new reads when any value is unavailable or at least one hour old. Preserve the previous map on a skipped run. The pilot used a single local run. No recurring worker or publisher login was provisioned. Before activation, provide a reliable quota feed and test the publisher permissions, schedule and hosted retrieval.

### Verification and release

Python 3.12 with the locked pipeline extra passed Ruff, mypy and 52 tests on isolated PostgreSQL with PostGIS using `python -m pytest -q --tb=short -x`. Starlette emitted one TestClient deprecation warning. A rerun exposed a weather test selecting an arbitrary history file. The fixture now selects the scheduled first morning explicitly. The weather job is unchanged. Coverage tests include the 79.99% exclusion, the exact 80% cutoff, a lower-quality tile on the same date, preservation of the last qualifying map, idempotent writes, quota thresholds and tenant denial.

Node 24.24.0 and Next.js 16.5.3 passed build, lint, type checking and all 35 Playwright tests in Chrome. Next.js emitted the existing workspace-root warning about multiple lockfiles. A 375 px test checked that the four metric buttons occupy two equal rows, switching to the latest mask hides index values and cross-source changes are suppressed.

The Vercel Hobby team overview showed 30 seconds of 4 CPU hours and 28.84 MB of 100 GB fast transfer. The dashboard did not show build minutes. The Free Neon project reported 2,353 compute seconds and 1,171,558 transfer bytes before the release. The database measured 17,555,456 bytes. These observations describe one point in time and cannot authorize future jobs.

Neon migration 0009 and publication ran in one transaction. The first attempt rolled back on exact coordinate equality because the public GeoJSON export rounded coordinates. Before retrying we verified identical exports to nine decimal places and a maximum Hausdorff distance below 1e-12 degrees. The transaction checked both conditions, the database revision, organization, block code, revision ID, state, simulated origin and expected record count. Neon then reported 58 block observations, four index previews, three additional masks and 160 kB for the scene table including indexes. The six boundaries remained submitted with no approvals. Four candidate sites and two memberships remained present. Row-level security is forced and the API role has select access without write privileges on the scene table.

Both Hobby deployments reported READY in Singapore. Production returned 200 on the web homepage and 401 for anonymous session, boundary and imagery requests. Chrome at 390 × 844 rendered all four sample blocks on the hosted frontend using intercepted responses, simulated sign-in and local copies of the processed scenes. The document width remained 390 px throughout. An authenticated production request from the owner's physical phone remains unverified.

## Province navigation and remaining work · 2 January 2027

The map initializes from the selected province before the geometry request completes. With approved results the map fits those features. When results are empty the map keeps its initial frame or any pan made while loading. Reset restores the selected area. All provinces with no results restores the national view. No submitted geometry enters the approved layer.

The 38 approximate frames in `apps/web/app/province-frames.ts` use [province GeoJSON from Ardian Saputra Hasibuan](https://github.com/ardian28/GeoJson-Indonesia-38-Provinsi/tree/486e89ca57c9f9910991dbf00afca26297b3baa3/Provinsi) ([license](../licenses/indonesia-province-frames.txt)). Match names to PlantIQ's BPS codes because several Papua source codes repeat. Round geographic minima down and maxima up to 0.01 degrees. Use the frames only for navigation. Administrative verification, area calculations and permissions are independent of these frames. The browser needs no additional service or geometry download to select a frame.

Node 24.24.0 and Next.js 16.5.3 passed build, lint and type checking. Playwright passed all 37 Chrome tests. The province checks cover 38 distinct frames inside the national view, center coordinates at widths of 932 and 390 px, resetting after a pan, Lampung, Bengkulu, Southwest Papua and the national fallback. The browser used local fixtures for map tiles and GIS responses. The selected-province change was verified locally and has not been deployed to Vercel. Neon still showed three submitted pilot boundaries per organization at this check.

### Open acceptance work

| Area | Decisions | Next verification or implementation |
| --- | --- | --- |
| Boundaries and editing | 1–4, 9, 47–48 | Independently review each pilot estate before its blocks. Verify both tenants on a phone, support reopening saved drafts, comparing concurrent edits and retrying without losing geometry. Extend provisional vegetation beyond submitted synthetic examples when authorized. |
| Map and block panel | 7–8, 10–14, 39–40, 44–45 | Complete the expandable phone panel with acquisition dates, weather and road access. Verify viewport IDs against the table, movement performance and usability on physical devices. Benchmark GeoJSON and the existing authorized vector tiles. |
| Imagery and storage | 5–6, 15, 19–21, 49–52 | Verify hosted reads after approval, add map-wide mixed-date warnings and per-block capture labels, and validate private clip retention and regeneration. Connect reliable quota measurements and verify the scoped worker before enabling daily refresh. |
| Elevation and slope | 16–18, 27–28 | Add GLO-30 and survey elevation, 10/50 m contours, median slope and selectable coverage by three groups and seven classes. |
| Land cover | 22–26 | Intersect the 2021 palm layer with blocks, separate missing coverage, collect dated survey evidence and compare approved classes with historical mapping. |
| Transport and water | 29–38, 41 | Implement reviewed road, water and drainage geometry, symbols and filters. Compute distances, alternatives and inspection follow-up. |
| Cartography | 42–43, 46 | Persist visual styles and layer order. Generate attributed A4/A3 PNG and PDF exports on device. |
| Phase exit | Roadmap | Check area reference error within 1%, independent index error within 0.0001, CRS round trips, masking, tile and cache isolation, and authorized Nebius schema evidence. |

# Phase 2 frontend handoff

The owner approved the workspace design for desktop and mobile. The feature uses the Phase 1 session, tenant selector and authorized API reads. Field records are synthetic frontend fixtures.

## Decisions

- The revised navigation contains Overview, Map, Blocks and Alerts. Above 1024 px the sidebar can collapse to icons. Smaller screens use a modal left drawer. Both show Administration only for authorized roles. The sticky header groups account, language and theme controls.
- Map groups illustrative parcels by estate. Selecting a preview shows that whole estate first. Each block has keyboard-accessible controls on the enlarged plan and in its legend. Returning to the gallery restores scroll and keyboard focus. Shapes and positions are fictional, independent of area values and unsuitable for navigation or measurement.
- The shared province selector defaults to All provinces and uses 38 province names and statistical codes from [BPS SIRUSA, variable 319980](https://sirusa.web.bps.go.id/metadata/variabel/bc793557-625b-bcdb-7153-9603ade7e1a3). The organization defines the accessible portfolio. A province narrows that portfolio. The fixture portfolios demonstrate Lampung, Bengkulu, Riau, Kalimantan Barat, Sulawesi Barat and Papua Barat Daya. Province names retain their official spelling in each UI language.
- Overview leads with high-priority alerts alongside a descending horizontal bar chart of block area by province. Alerts come first on phones. The longest bar represents the largest selected provincial total. The summary reports estate count, block count, total hectares and active alerts in the same scope. Alerts sort by priority, then by latest timestamp. Alert date filters are inclusive local dates in Asia/Jakarta.
- Blocks support name search and estate filtering. Alerts support title and block search plus estate, type, priority and date range filters. Mobile filters use an Apply/Reset sheet. Desktop filters apply immediately. Detail pages preserve each list's filters. Changing organization resets province, filters and detail selection. Changing province clears incompatible estate filters and detail selection.
- Data status and evidence source appear in the lists. Block details show synthetic area, slope, land cover and related alerts. Alert review shows the reason, block conditions, evidence and a field-verification checklist in read-only form.
- Leaf green actions, blue area bars and warm priority colors sit on charcoal or warm white surfaces. The sign-in landscape uses decorative contour lines and a parcel outline. A failed session connection offers a single retry before restarting the Google challenge. Brief detail and filter transitions honor the system reduced-motion setting.
- Details and filters are in workspace state. Refreshing the page starts a new view with default filters.

## Screen-to-data mapping

| Screen | Minimum fields | Later integration |
| --- | --- | --- |
| Organization and province selection | Authorized organization ID and name, BPS province code and display name | Phase 3 associates authorized field data with stable tenant, estate and province IDs. |
| Overview and block list | Estate ID, block ID, province code, area in hectares, availability status and active alert references | Phases 3–4 supply scoped queries, versioned inventories and units. Counts follow the same scope as the lists. |
| Estate gallery and enlarged plan | Estate and province identifiers, block ID, labelled area, vegetation and schematic legend | Phase 4 replaces schematic buttons with authorized geometry and spatial queries. |
| Block detail | Block scope, area, slope in percent, land cover and linked alerts | Phase 4 publishes geometry and derived attributes with provenance, resolution and coverage. |
| Alert register and review | Alert ID, block ID, category, priority, timestamp, evidence label, reason and verification checklist | Phases 4–5 provide source-backed observations and evidence identifiers. Phase 8 can retrieve this evidence for explanations. |

The frontend selects fictional portfolios by the existing demo organization names. The fixture bundle is public sample data. Future operational records need backend enforcement and stable organization IDs. This phase contains no real parcel geometry, GIS analysis, suitability score or inference. Phase 3 still needs an approved data source, permitted sample, crop target, units and provenance policy.

## Initial verification

Verified 29 December 2026 on the local Phase 2 branch using Windows, Node 24.24.0, Next.js 16.5.3, Playwright 1.66.1 and Chrome 159.

| Check | Result |
| --- | --- |
| `npm run lint`, `npm run typecheck`, `npm run build` | Passed. The production build started at 127.0.0.1:3100. |
| `pwsh -NoProfile -File .\scripts\local.ps1 browser` | All 11 tests passed. The Phase 1 suite continued to exercise the live local demo API. The four added journeys used synthetic sessions and API responses. |
| Locale and layout coverage | Keyboard navigation, block search, detail focus, filter retention and page width were exercised in both themes at 320, 768 and 1440 px across all three locales. |
| Data and permissions | Verified 38 province options, priority and date ordering, empty provincial coverage, organization reset, auditor access, loading error and retry, reduced motion, and the mobile Apply/Reset flow. |
| Hallmark and screenshots | Sloplint rendered the workspace with a loopback fixture session and reported zero failures. One static warning mistook the existing password visibility icon for a second filled action. Shared native filter styling was explicitly accepted. Local screenshots cover desktop overview, light-theme blocks, mobile alerts, mobile filters and alert detail. |

On the first browser run, broad locator names matched both Overview headings and could not match wrapped native selects reliably. Tests now use the exact heading and accessible combobox names. The final run passed. Backend source, database schema and dependency manifests are unchanged. Phase 2 added no live email, GIS, hosted mobile access or Nebius verification.

## Responsive revision verification

29 December 2026, local Windows workstation, Node 24.24.0, Next.js 16.5.3, Playwright 1.66.1 and installed Chrome.

- From apps/web, npm run lint, npm run typecheck and npm run build passed. Next reported an extra lockfile in the repository root. Both lockfiles were left untouched.
- From the repository root, `pwsh -NoProfile -File .\scripts\local.ps1 browser` passed all 13 tests in 41.9 seconds. The first run matched the framework's hidden announcer as well as the offline message. The assertion now targets the form. An intermediate run timed out during concurrent browser checks. The final run used a single worker without a concurrent render audit.
- Verified desktop margins of 24–32 px at 1440, 1600 and 1920 px, icon collapse, drawer dismissal, focus and scroll restoration from parcel detail at 320, 390, 768 and 1024 px. Checked province totals, empty coverage, organization changes and permission visibility. Existing navigation tests cover both themes and all three locales.
- Inspected local screenshots of login, overview, drawer and estate diagrams. Hallmark Sloplint app render checked login and a synthetic workspace, with zero failures. Accept finding 39b because each 96 px priority row is one action containing both the title and block context, keeping the whole row selectable. Keep the existing sign-in artwork exemption and shared styling for related controls. The icon button warning remains.
- Browser viewport tests do not certify physical devices. The Google button rendered, while credential exchange and OTP delivery used test fixtures. No changes to the authentication service, spatial services or database. Phase 3 remains pending approval.

## Map layout and navigation alignment

The Map title and simulation label sit above a shared panel. The panel keeps organization and province controls above the diagrams. Its content width determines the column count. Widths of at least 960 px use three columns, widths from 620 to 959 px use two, and narrower widths use one. Only estates in scope appear. The four-estate Lampung portfolio fills one row and starts a second at desktop widths.

On 29 December 2026, using the Windows toolchain above, npm run lint, npm run typecheck and npm run build passed. The existing root lockfile warning remains. The local browser script passed 14 tests. The new layout test compares the menu and sidebar icon centers in both sidebar states at 1440 and 1920 px. It checks title separation, filter alignment, column count and panel bounds at 320, 390, 768, 1024, 1440 and 1920 px. Local screenshots cover dark and light desktop layouts, the compact sidebar, tablet and phone. Checks used Chrome viewports and simulated records.

## Compact sidebar follow-up

The desktop menu slot and compact sidebar now share a 76 px width. The 44 px buttons sit between 16 px insets, with centers 38 px from the left edge. The vertical divider continues through the header, with the brand outside that column. This replaces the prior viewport-dependent left margin. The right content margin remains responsive.

In Chrome with the synthetic Bengkulu session, the menu toggle and all four compact navigation buttons measured from x = 16 to x = 60 at 1920 px in dark mode and 1366 px in light mode. Local screenshots show both states. The desktop test now checks the button edges and column widths as well as icon centers.

Using the same local toolchain, lint, typecheck and production build passed. All 14 Playwright tests passed in 31.7 seconds, including alignment at 1025, 1366, 1440, 1920 and 2560 px. The additional root lockfile warning remains.

## Scope alignment and interactive estate plans

Overview, Blocks and Alerts put the shared selectors on a separate row below the title and above the data. List filters share this row when space permits. Narrow screens group the smaller filters in the existing sheet. The Map gallery opens an entire estate before an individual block. The legend sits beside the enlarged plan or below it on narrow screens. Selecting a parcel or its legend row opens the same detail. The initial view fits the entire estate and supports zoom up to 3×.

The diagram is a synthetic frontend illustration. Its major contour interval is 25 m, with intermediate lines at 5 m intervals. The north arrow, stream and road positions are illustrative. The dashed estate road follows the southern block edge, meeting the asphalt road to the west and the through road to the east. A main road runs across the south. All seven layers can be toggled independently. No geometry, elevation observations or routing data are used.

Vegetation labels and colors update the map, legend and related cover values. The initial in-memory legend was superseded by browser persistence below. Zoom still resets on leaving the enlarged view.

With Node.js 24.24.0 and the Windows toolchain above, `npm run lint`, `npm run typecheck` and `npm run build` passed. The existing extra lockfile warning remains. All 16 Playwright tests passed in 37.6 seconds via `pwsh -NoProfile -File .\scripts\local.ps1 browser`. The scope row was checked at nine widths from 320 to 1920 px. Estate checks covered 320, 390, 768, 1024 and 1920 px, all seven layer switches, road labels, contour weights, per-block customization, reset, zoom and navigation. Reviewed local light and dark screenshots. Chrome viewport simulations do not verify physical devices or real terrain.

## Local legend preferences and frontend review

The [coverage review](frontend-coverage.md) traces all 15 modules and separates Phase 2 acceptance from later product work. Alerts now support independent, case-insensitive search by localized alert title or block. The query survives detail navigation. Narrow toolbars group extra filters in the filter sheet.

The client reads one versioned localStorage entry when an authenticated workspace mounts. Changes write only non-default vegetation, colors and hidden layer IDs for the current fixture portfolio. Reset removes the active estate's choices and removes the entry when empty. The namespace uses a non-secret 64-bit fingerprint of the session email and tenant ID because the session does not expose a stable user ID. No raw email, credentials, map geometry, records or zoom levels are stored. The fingerprint is a preference key, not an access control. Any script on the same origin can read these preferences. Do not use it to protect sensitive or real operational data.

Settings survive sign-out, refresh and organization switches on the same browser profile and origin until reset or site data deletion. They do not sync across devices or different ports. Concurrent tabs may overwrite one another. Unknown fixture IDs and invalid choices are discarded, malformed or oversized records fall back to defaults, and storage failures show a localized temporary-session notice. No additional dependency, API call or database write is required.

### Verification

- Windows, Node.js 24.24.0, Next.js 16.5.3, Playwright 1.66.1 and Chrome. From apps/web, `npm run lint`, `npm run typecheck` and `npm run build` passed. The local extra lockfile warning remains. From the repo root, `pwsh -NoProfile -File .\scripts\local.ps1 browser` passed 19 tests in 37.9 seconds. Added coverage for alert search, scoped persistence, per-estate reset, malformed records, quota errors and blocked storage.
- Measured serialized UTF-8 sizes in Chrome using TextEncoder on localStorage entries. One oil palm and blue color override on LPG-01 with the main road hidden used 91 bytes for the JSON value and 34 for the key. Five oil palm and green color overrides across four estates with all seven layers hidden in each used 661 bytes for the value and 34 for the key. These are payload sizes, not browser memory or latency measurements.
- Sampled ten foreground and background token pairs in both themes, including primary text, muted text, navigation accent, parcel labels, error and medium priority. Minimum contrast was 6.16 to 1. Reviewed alert layouts at 320 and 1440 px. These checks do not establish full WCAG conformance or physical phone performance.
- The release scope is a local frontend preview. The next data engineering work requires Phase 3 approval, source rights, schemas and a reproducible snapshot. Keep operational writes disabled.

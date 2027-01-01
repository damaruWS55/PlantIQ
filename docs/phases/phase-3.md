# Phase 3 · Data engineering

**Status** — Local development approved after planning. The owner has not approved cloud provisioning, paid resources, deployment or publication. The following decisions define the target. The verification section distinguishes working features from open work.

Use one branch per phase starting at Phase 3. Start `phase-3/data-engineering` at `origin/main` (base `4d01551`), group changes by feature in commits and review the phase in one PR to main. Keep [Phase 2](phase-2.md) functional. Apply the same `phase-N/feature-name` convention in later phases after approval.

## Decisions

| ID | Area | Decision |
| --- | --- | --- |
| D1 | Purpose | Trace weather and land conditions for prospective oil palm sites in Indonesia. Do not issue a suitability verdict. |
| D2 | Variables | Rainfall, temperature, elevation, slope, land cover, soil type, soil pH, drainage, distance to roads and distance to water. Label unavailable values. Phase 4 calculates actual spatial distances. |
| D3 | Geography | Keep all 38 province choices. Test public weather at Lampung and Bengkulu reference points. Simulate Riau, Kalimantan Barat, Sulawesi Barat and Papua Barat Daya. Other provinces show no data. |
| D4 | Feed | Start with NASA POWER daily temperature and precipitation. Verify source metadata, units, rights and dates before use. |
| D5 | Shared data | One shared PostgreSQL/PostGIS service with individual accounts and scoped permissions. Use disposable local test databases for destructive tests. |
| D6 | Development | Run Next.js via npm and the FastAPI application and data worker via Docker Compose. Keep the existing Python codebase and migrations. |
| D7 | Automation | Prefect checks each morning and evening. Catch late data, prevent duplicates and preserve the last valid publication after failure. |
| D8 | Screens | Weather summary on Overview and detailed Data page for authorized technical users. No manual rerun button. |
| D9 | History | Test 12 full calendar months per pilot location including gaps, month boundaries and annual views. |
| H1 | Budget | IDR 0 for the whole team. No payment card, expiring trial, forced top-up or automatic paid upgrade. Stop on quota exhaustion. |
| H2 | Database | Neon Free is the shared database choice. Verify PostGIS, restricted roles, migration and restore before connecting. |
| H3 | Availability | The phone demo and scheduled ingestion should work when all laptops are off. Evaluate Render Free for web/API and Prefect Cloud Hobby for scheduled execution separately. Allow cold starts. |
| H4 | Access | Only Damar and the database lead have direct human database access. Frontend and QA/QC use the app or API. Data Science receives authorized exports. |
| U1 | Monitoring | Put morning and evening run status, latest data date and missing-day count first on phones. |
| U2 | Charts | Stack rainfall bars above a temperature line on the same dates. Support 7 and 30 days, 3, 6 and 12 months and a custom interval. |
| U3 | Diagnostics | Show stage durations, retries, accepted and rejected counts, missing dates, failure stage and next schedule without exposing credentials. Use a bottom panel on phones and a right panel on desktop. |
| U4 | Overview | After urgent alerts on mobile, show a compact card with location, observation date, rainfall, temperature, source and history link when allowed. |
| U5 | Export | One ZIP per location and date range containing daily CSV, a column dictionary, dataset version and a missing-date list. Identify units and origin. |
| U6 | Interaction | Selecting a day highlights both charts and updates a fixed readout without shifting content. Support keyboard operation, touch, reduced motion, both themes and all three locales. |

## Phase 3 completion decisions

The owner selected these six policies after the local weather preview. See [candidate site verification](#candidate-site-verification) for the local implementation status. The choices below preserve the questionnaire order.

| Decision | Agreed behavior | Evidence required before closure |
| --- | --- | --- |
| 1 · A · Site identity | Give each prospective site a unique ID. Sites may share a weather point while keeping their own land observations and sources. | Link two sites in one province to the same weather point. Change one site's soil record and verify the other site is unchanged. |
| 2 · A · Conflicting values | Show both values and their sources in the profile and export. Flag the conflict for review and leave the reference value null until a reviewer selects a value and records a reason. | Use pH 5.2 and 5.8 as test inputs for one period. Compare the profile and export before and after review. Keep both source records. |
| 3 · C · Review authority | Damar or the designated Data Science lead may decide through the app if they did not enter the data under review. QA/QC inspects the decision history. Direct database access stays as defined in H4. | Enforce organization, reviewer permission and separation from data entry on the server. Deny self-review, unauthorized roles and missing reasons. Verify the chosen value, reviewer, reason and time in the audit history. |
| 4 · A · Morning failure | After three failed morning attempts, retry once one hour later. If that fails, wait for the evening slot. Keep the last valid data and its timestamp visible. | Simulate failure with a controlled clock. Verify exactly one delayed attempt, no further attempts before evening and no duplicate rows on recovery. |
| 5 · A · Processing quota | When free processing stops and reads remain available, allow authorized access to the last valid data and existing ZIPs only. Pause changes and review decisions. No paid fallback. | Exhaust a test quota. Check that existing downloads still respect permissions, new ZIP generation and writes stop, and the last version stays intact. |
| 6 · B · QA observation | Observe six automated slots over three consecutive days in Asia/Jakarta, one morning and one evening per day. | Record scheduled and actual times, outcome, data version, gaps and duplicate counts for each slot. Retries and manual runs do not count as additional slots. Retain phone, recovery, access and ZIP checks. |

## Work allocation

Four people share five functions. Damar coordinates ownership, scope and review alongside a delivery role. Assign the remaining responsibilities by function. No additional teammate is assumed.

| Function | Deliverable | Review evidence |
| --- | --- | --- |
| Owner | Coordinate source permissions, budget, access and merge decisions | Recorded approvals, open gates and release review |
| Database | Tenant keys, migrations, storage, snapshots, recovery and runtime grants | Migration cycle, restore evidence and scope tests |
| Data Science | Source mapping, quality rules, reproducible simulations and export checks | Source references, unit tests, gap reconciliation and reproducible dataset version |
| Frontend | Overview, Data, localized states, chart navigation, export interaction | Screen captures and keyboard and touch journeys |
| QA/QC | Independent checks of each path, including failures and access denial | Reproducible cases, expected and actual results, fixture IDs and defect log |

## Acceptance tests

| Case | Required result |
| --- | --- |
| Q1 · Scope | Both pilots and all four simulated locations retain the correct labels. Other provinces do not borrow observations. Changing organization cannot expose the prior tenant's data. |
| Q2 · Time | Account for every UTC date in 12 complete months. Include a leap-year fixture. A missing reading remains null. A real zero is retained. Display run times in Asia/Jakarta. |
| Q3 · Quality | Feed malformed schemas, missing source rights, invalid units, duplicate IDs and invalid values. Preserve reasons, reconcile accepted plus quarantined input and avoid duplicate published keys. |
| Q4 · Replay | Run the same backfill twice with the same inputs. Normalized digests match. A corrected partition gets a new version. A failed load keeps the preceding snapshot readable. |
| Q5 · Scheduling | Capture both scheduled slots, a retry and a failure. Check per-stage timing and counts. With laptops off, verify a scheduled run and a phone request before claiming hosted availability. |
| Q6 · Access | Reject unauthenticated, revoked, wrong-tenant and unauthorized export requests. Audit permissions on the server. No secrets in diagnostic views, exports or logs. |
| Q7 · UI | Verify Overview and Data at 320, 768 and 1440 px in id-ID, en-US and zh-CN. Test keyboard, touch, missing dates, reduced motion and dark/light themes. |
| Q8 · ZIP | Confirm all four files, inclusive dates, matching counts, units, provenance and snapshot ID for each permitted origin. Refuse a changed snapshot instead of silently switching the export. |
| Q9 · Recovery | Verify migration, backup and restore on disposable resources. Simulate quota exhaustion without paid failover or damage to the last valid publication. |

## Local weather preview

Use the Phase 3 checkout and the existing [local database, API and web setup](../../README.md#clean-installation-on-another-machine). Run the following commands in a separate terminal from the repository root. On Windows these commands work in CMD or PowerShell. The worker has a separate Python environment so it does not replace packages in the running API.

```sh
cd apps/backend
uv run --locked --isolated --extra pipeline python -m pipelines.weather --backfill
```

Run the same command without `--backfill` to recheck the most recent seven days, earlier gaps and new dates. The first run without history also fills the full window. Use one writer at a time. Both the worker and the API default to `apps/backend/.weather` when started from `apps/backend`. For a different path, set the same absolute `PLANTIQ_WEATHER_DIR` in both processes. Keep the directory outside version control.

Open [the local app](http://127.0.0.1:3100), sign in and choose **Overview** or **Data**. The API checks weather point access in PostgreSQL using organization IDs. With all provinces selected, weather shows the first location in the selected portfolio. Its heading names the location. Select a specific province to switch locations. Weather describes a reference point, never a national or provincial average. Admins and analysts have history and export access within their memberships. Auditors see the weather overview and can inspect candidate site profiles and decision history.

The worker keeps raw inputs by digest in Bronze, normalized partitions and rejected values in Silver and versioned Parquet files and run manifests in Gold. It replaces the current JSON snapshot only after validation and publication. Follow the run manifest's parent and partition start to trace reused rows. A fetch timestamp records local acquisition, not the original publication time of each measurement. Missing readings stay blank in the CSV. Downloading after a version change requires refreshing the data.

### Reading weather timestamps

Weather ZIP schema 2 keeps four files. In `daily.csv`, `rain_first_seen_utc` and `temp_first_seen_utc` record when PlantIQ first fetched the current value for that day since its last change. A corrected rainfall value leaves the temperature timestamp intact. Zero is a reading. A blank timestamp means either a missing reading or unavailable history. The manifest identifies the run that produced the exported snapshot. Its fetch time can be later than the individual readings.

New publications carry these timestamps forward even on full replays. For older snapshots, the API and worker can reconstruct the linked history from up to 800 matching Gold and Silver partitions. A legacy full reload starts a new chain. The timestamps describe the retained history only. They cannot establish when the provider published the data or when a user could first query it. A processing pause can still serve an existing schema 1 archive without the new fields.

## Docker and Prefect

The configured Windows host has Docker Engine in the dedicated PlantIQ-Docker WSL 2 distribution on D. The owner's WSL settings limit the shared WSL VM to two processors, 2 GiB of RAM and 3 GiB of swap on D. The launcher starts the engine on demand. It does not install a Windows startup task.

From the repository root in CMD or PowerShell, use these commands individually. The CMD launcher runs the existing script with built-in Windows PowerShell and a process-only RemoteSigned policy. It works when PowerShell 7 (`pwsh`) is missing from PATH.

```bat
.\scripts\docker.cmd start
.\scripts\docker.cmd status
.\scripts\docker.cmd qa
```

Use `backfill` instead of `status` for an initial load on an empty checkout, outside scheduled runs. Use `stop` to stop the project without deleting volumes. On Linux with Docker Compose, use `sh scripts/compose-demo.sh up -d --build --wait`, then `sh scripts/compose-demo.sh ps -a`. The demo worker needs write access to apps/backend/.weather as UID 10001. Run a single writer. The Windows API and the demo API read the same weather snapshots. Keep personal data and credentials out of this directory.

The Compose demo uses a separate PostGIS database and a loopback-only API on 8110. The host web app continues on 3100 with its existing API on 8100. Database accounts, login sessions and candidate site changes are separate. The one-shot bootstrap job exits with code 0 on success. Local generated passwords stay in the WSL user's protected configuration directory. Keep that file with the corresponding volume. Avoid sharing expanded Compose configuration or container environment output. Prefect and PostgreSQL have no published ports.

The base compose.yaml alone expects an already migrated PostgreSQL database reachable via the restricted runtime `PLANTIQ_DATABASE_URL`. Its default API port is 8100 and its weather volume is private to the stack. The demo launcher additionally loads compose.demo.yaml. Use the launcher on the configured host to avoid a port conflict.

### Scheduling and retries

The runner polls a private Prefect server with a persistent state volume and one concurrent flow. A cron schedule in Asia/Jakarta triggers at 07:00 and 17:00. The original scheduled time selects the slot and the preceding UTC day. Expired slots are rejected. Manual loads do not count toward QA.

After three transient morning fetch failures at a point, Prefect receives one job due 3,600 seconds after the third failure. The runner is free during the wait. The job targets the failed point alone and permits one fetch. A request key and a claim file prevent duplicate delivery. Stale retries expire at the evening slot. Permanent client errors and invalid input are not retried after an hour. If the delayed attempt fails, the previous valid snapshot remains readable until a later successful load. A stopped worker or an unavailable Prefect server can delay or prevent execution. Inspect the server and worker if a slot is missing.

The QA report groups per-point history by the original scheduled time. It uses the latest outcome for each point and counts a slot as successful when all six points succeeded with zero duplicate dates. Six successful slots across three consecutive local calendar days form one window. Missing observations are reported separately. A local window does not prove operation with the laptop off.

### Docker verification

On 30 December 2026 the host used WSL 2.6.2, Alpine 3.25.1, Docker Engine 29.10.2, Compose 5.8.1, PostGIS 17-3.5 and Prefect 3.9.9. All checks used the local Compose project. No cloud accounts or hosted services were provisioned.

| Check | Evidence |
| --- | --- |
| CMD launcher | With a process PATH containing only System32 and Windows PowerShell, `where pwsh` found no executable. The CMD wrapper passed status, start and qa. All four running services were healthy after startup. No persistent PATH or execution policy change was needed. |
| Build and startup | Compose validation, image builds and the PowerShell launcher passed. Initial database startup raced TCP readiness. The final health check waits for TCP before migrations. Bootstrap exited 0. API, database, Prefect server and worker ran together. |
| Persistence and access | The deployment and cron schedule survived server recreation. The scheduler reported 17:00 WIB on 30 December followed by 07:00 and 17:00 on 31 December. Tested authenticated reads, weather ZIP integrity and logout for both demo portfolios. The Windows app on 3100 returned the same updated run IDs and 394 dates per public point as the shared directory. |
| Ingestion | The initial container backfill and a manually triggered Prefect run succeeded. A second run through the rebuilt runner updated all six points without changing their dataset versions. These were manual checks. |
| Retry | The first drill failed when Python multiprocessing tried to reopen stdin. Mounting the script as a file fixed the test. A disposable deployment with a temporary synthetic data directory simulated three network failures. The test shifted the failure clock, verified the exact 3,600-second difference in Prefect, submitted twice with one resulting run ID, and observed one real queued retry complete with no duplicate dates. No hour-long live outage was observed. |
| Regression | Ruff lint and format checks and mypy passed. The isolated backend suite passed 43 tests, including recovery, fourth-attempt failure, permanent HTTP failure, stale delivery, pause and six-slot counting. One Starlette test transport deprecation warning remains. No frontend changes in this increment. |
| Acceptance still open | The QA command reported zero observed automatic slots at 15:16 WIB. No three-day acceptance window or laptop-off operation is claimed. |

To repeat the retry drill from WSL between 08:00 and 16:55 WIB, run from the repository root with the local stack active.

```sh
sh scripts/compose-demo.sh run --rm -T --no-deps \
  -v "$PWD/apps/backend/tests/prefect_drill.py:/tmp/drill.py:ro" \
  worker python /tmp/drill.py
```

## Initial weather preview verification · 30 December 2026

Local Windows checks used Python 3.12.14, uv 0.12.13, DuckDB 1.5.6, Prefect 3.9.9, Node 24.24.0, Next.js 16.5.3 and Playwright 1.66.1. No hosted resources were created.

| Check | Observed result |
| --- | --- |
| Manual backfill and incremental run | All six locations had 394 distinct UTC dates from 2025-12-01 through 2026-12-29. Both reference points had 786 populated values out of 788. Both variables were missing on 29 December. The four synthetic series were complete. Rechecking 23–29 December kept all six dataset versions unchanged. |
| API and worker | `pwsh -NoProfile -File .\scripts\local.ps1 test` passed 36 tests against the disposable test database, including leap day, replay, correction, retry, last-good recovery, scope and export checks. One Starlette TestClient deprecation warning. Ruff check and format passed. mypy passed for the nine source modules under src. |
| Web | In apps/web, npm lint, typecheck and production build scripts passed. Next.js warned about multiple lockfiles. The local browser suite passed 20 tests in Chrome. The weather fixture checked 320, 768 and 1440 px widths across three languages and two themes, keyboard navigation, a stale export and date selection. No physical phone was tested. |
| Live browser export | The Lampung 12-month selection produced 365 distinct dates from 2025-12-30 through 2026-12-29. CRC, snapshot ID and entries checked for daily.csv, missing.csv, columns.json and manifest.json. Two missing variable entries covered a single date. |
| Scheduling | The first pass validated only YAML and the deployment entry point. See the later [Docker verification](#docker-verification) for the working local stack. |

The public runs used the [NASA POWER Daily API](https://power.larc.nasa.gov/docs/services/api/temporal/daily/) v2.10.6 on 30 December 2026, with T2M and PRECTOTCORR in UTC and source identifiers MERRA2 and GEOSIT. Data courtesy of the NASA Langley Research Center POWER Project funded through the NASA Earth Science Division. See the [POWER referencing guidance](https://power.larc.nasa.gov/docs/referencing/). The local reference link is not evidence of redistribution approval.

## Candidate site verification

On a fresh local demo, the standard seed includes the sites. For an existing Phase 1 or 2 demo, use the local migration owner in a separate terminal with `MIGRATION_URL` set as in the [installation guide](../../README.md#clean-installation-on-another-machine). From apps/backend run the following, then restart the API with its restricted runtime account and rebuild the web app.

```sh
uv run --locked alembic upgrade head
uv run --locked python -m plantiq.demo --sites-only
```

The local demo now uses revisions 0004 and 0005. The site seed ran twice without duplicating the six weather points, eight simulated profiles or 50 observations. It designates the synthetic admin fixture as an owner stand-in for the two demo organizations. Real reviewer assignments remain unconfigured. A role alone does not grant review privileges. Only the database owner can provision a designated reviewer through the restricted database setup.

In **Candidate sites**, choose Lampung and compare SIM-18-01 with SIM-18-02. Both link to the same weather point. The first fixture has conflicting soil pH values of 5.2 and 5.8 on 1 December 2026. The second has an independent reading of 6.1. Admins and analysts can create demo profiles and append synthetic observations. The local limits are 100 sites per organization and 500 samples per site. Use fictional codes and sources only. Actual geometry and calculated distances remain in Phase 4.

The profile groups observations by site, attribute and date. A conflicting group has no reference value until an independent designated reviewer picks a source and records a reason. Submitting new evidence changes the group revision and keeps previous decisions in history. A separate profile ZIP contains profile.json with units, sources, observations, version and decision history. Reviewer IDs are omitted from the ZIP. The weather ZIP still contains four files.

For a local pause drill, set `PLANTIQ_PROCESSING_PAUSED=true` for both the API and worker before starting them. Site changes and new archives stop. Authorized requests can still retrieve cached ZIPs for the current version. The demo retains up to 32 archives per organization, each at most 512 KiB. Removing the flag and restarting resumes processing. This is a manual control. Automatic cloud quota detection has not been tested.

### Local checks · 30 December 2026

| Method | Result |
| --- | --- |
| From apps/backend with the pipeline extra, run Ruff check, Ruff format check, mypy and pytest against the isolated plantiq_test database | 38 tests passed, including migration up/down/up, organization isolation, independent reviewer designation, stale decisions, self-review denial, profile ZIP content and a simulated pause. Ruff passed and mypy checked ten modules. The existing Starlette deprecation warning remains. |
| With PostgreSQL client tools on PATH and MIGRATION_URL targeting the local test database, run `uv run --locked python tests/restore_sites.py` from apps/backend | The drill created two disposable databases. A custom-format pg_dump restored via pg_restore matched all rows in five tables, covering six points, eight profiles, 50 observations, two reviewer assignments and two decisions. Both temporary databases were removed. The drill excluded external weather files and hosted infrastructure. |
| From apps/web run npm scripts lint, typecheck, build and test against the local API with Chrome and the demo password configured privately | Production build and 21 browser tests passed. The new test checked candidate profiles at 320, 390, 768, 1025 and 1440 px in all three locales, download, navigation and scope changes. A 390 px screenshot first exposed overlapping actions. After the fix the automated layout check and visual recheck passed. Next.js reported multiple lockfiles. |

### Weather export verification · 30 December 2026

With Python 3.12.14 and the locked pipeline extra, `ruff check`, `ruff format --check` and `mypy` passed. From `apps/backend`, `python -m pytest -q tests/test_weather.py tests/test_schedule.py tests/test_api.py::test_weather_permissions_and_export` passed 10 tests against the isolated test setup. The Starlette test client deprecation warning remains. Cases include a late zero, a correction to only one variable, unchanged full replay, legacy recovery and export cache invalidation.

Authenticated downloads through the local Windows app returned four valid entries and 394 dates per public point. For both Lampung and Bengkulu, all 786 non-missing readings had parseable timestamps and both missing readings had blank timestamps. A local history check also recovered 788 timestamps per synthetic point across four points. These checks used retained inputs. They do not count toward scheduled observations. The Docker images were not rebuilt for this change.

Phase 3 remains open. Remaining work includes source rights, provider publication times where available, shared hosting and storage, automatic quota handling, physical phone QA and the six-slot observation. No site suitability assessment is available.

## Limits and prerequisites

Use the [data contract](../architecture/contracts.md), [storage decision](../adr/002-data.md), [rights inventory](../research/sources.md) and [security requirements](../../SECURITY.md). Never repurpose a Phase 2 drawing or city reference point as surveyed plantation geometry. Keep public grid estimates separate from field observations and synthetic inputs.

Before hosting, verify current free terms, account eligibility, access controls, private connectivity, scheduling capacity, durable storage, backup recovery and mail compatibility. Check [Neon](https://neon.com/pricing), [Render](https://render.com/docs/free) and [Prefect](https://www.prefect.io/pricing). No permanent free service or uptime is guaranteed. Escalate incompatible platform requirements before changing architecture. No external release of data until rights are checked. Phase 4 remains subject to separate approval.

### Hosted weather refresh
Neon migration 0006 stores versioned daily publications, current pointers and run history. The API reads a publication after checking the organization's weather-point access. The hosted Prefect flow runs on a standard Ubuntu GitHub Actions runner in the public repository. Its dedicated database credential is stored in the GitHub Actions secret PLANTIQ_WEATHER_PUBLISH_URL. Only the two public reference points are refreshed. The target times are 00:00 and 10:00 UTC (07:00 and 17:00 WIB). Runner queues can delay execution. A manual dispatch uses the selected current slot, including the previous evening before 07:00 WIB. A repeated slot reuses its result. Failed morning fetches eligible for retry wait an hour on the runner. Set repository variable PLANTIQ_WEATHER_PAUSED=true to pause new jobs. The workflow is installed independently on main. GitHub can disable schedules in inactive public repositories after 60 days. Check both the Actions history and the published data before signing off six consecutive scheduled runs.

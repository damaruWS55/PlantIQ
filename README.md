# PlantIQ

PlantIQ helps Indonesian plantation teams explore estate maps, inspect blocks and review field alerts. The demo uses simulated field data. It runs on Next.js and TypeScript, a Python API built with FastAPI, and PostgreSQL with PostGIS.

The [Phase 3 local build](docs/phases/phase-3.md#local-weather-preview) adds daily rainfall and temperature estimates for two public reference points, four simulated locations and per-location ZIP exports. Weather requires an initial download on the Phase 3 branch. The Phase 2 installation below still works without a weather worker.

On the Phase 3 branch, open **Candidate sites** to compare land observations, inspect conflicting sources and download a simulated profile. For an existing local database, follow the [site migration and demo setup](docs/phases/phase-3.md#candidate-site-verification).

For the [local Docker and Prefect demo](docs/phases/phase-3.md#docker-and-prefect), use CMD from the repository root on the configured Windows host. The launcher uses built-in Windows PowerShell. The worker checks the six weather points at 07:00 and 17:00 WIB.

```bat
scripts\docker.cmd start
scripts\docker.cmd status
scripts\docker.cmd qa
```

## Set up a new installation

Install [Node.js 24 with npm](https://nodejs.org/en/download) and [uv](https://docs.astral.sh/uv/getting-started/installation/). [Download the ZIP](https://github.com/damaruWS55/PlantIQ/archive/refs/heads/phase-2.zip) or [clone the project](#get-the-source), then run these commands from the repository root.

```bash
npm --prefix apps/web ci
uv python install 3.12
uv sync --directory apps/backend --locked
npm --prefix apps/web run build
```

[Set up PostgreSQL 17 and PostGIS](#clean-installation-on-another-machine) once and [start the API](#3-start-the-api-and-web-app). In a second terminal at the repository root, start the web app.

```bash
npm --prefix apps/web start
```

Open [PlantIQ at 127.0.0.1:3100](http://127.0.0.1:3100) and sign in as `admin@example.test` with the demo password you chose during setup. On Windows, use Command Prompt or replace `npm` with `npm.cmd` if PowerShell blocks scripts.

## Explore the demo

Choose an organization and province to see priority alerts and block area by province. Open **Map** and select an estate. Use the legend to change vegetation, colors and visible layers. Your browser remembers these settings for each account and organization. **Reset legend** restores the current estate.

Search **Blocks** or **Alerts** and open a record to review conditions, evidence and field checks. The maps are illustrative and the review is read-only. The interface supports Indonesian, English and Simplified Chinese. See the [frontend coverage review](docs/phases/frontend-coverage.md) and [Phase 2 test evidence](docs/phases/phase-2.md).

| Demo account | Lampung | Bengkulu |
|---|---|---|
| `admin@example.test` | Administrator | Analyst |
| `audit@example.test` | Auditor | No access |
| `analyst@example.test` | No access | Analyst |

## Get the source

```bash
git clone --branch phase-2 https://github.com/damaruWS55/PlantIQ.git
cd PlantIQ
```

Run the [installation commands](#set-up-a-new-installation) from this directory. The npm scripts live in `apps/web`, so the commands use `--prefix apps/web` to select the correct package.

## Install dependencies

### System requirements

| Tool | Version | Purpose |
|---|---|---|
| [Git](https://git-scm.com/install/) | Current release | Clone the source and manage changes |
| [Node.js and npm](https://nodejs.org/en/download) | Node.js 24.x | Install and run the frontend |
| [uv](https://docs.astral.sh/uv/getting-started/installation/) and Python | Python 3.12 | Install and run the backend |
| [PostgreSQL](https://www.postgresql.org/download/) | 17.x | Store accounts, memberships, sessions, and audit events |
| [PostGIS](https://postgis.net/install/) | 3.x compatible with PostgreSQL 17 | Store geographic data and support spatial queries |
| Playwright Chromium or Chrome | Installed for browser testing | Run automated QA tests |

The demo runs on a local PostgreSQL server with PostGIS. A Supabase account is optional for future hosting and is not required for this setup.

### Project dependencies

| Area | Packages | Purpose |
|---|---|---|
| Frontend | `next`, `react`, `react-dom` | Application framework and interface |
| Localization | `next-intl` | Translations and locale-aware formatting |
| Styling and icons | `tailwindcss`, `@tailwindcss/postcss`, `lucide-react` | Styles and icons |
| Frontend tooling | `typescript`, `eslint`, `eslint-config-next`, `@types/*` | Type checking, linting, and type definitions |
| Browser QA | `@playwright/test` | Automated browser tests |
| Backend API | `fastapi`, `uvicorn`, `pydantic-settings` | API server and configuration |
| Database access | `sqlalchemy`, `psycopg`, `alembic` | Database connections and migrations |
| Authentication | `argon2-cffi`, `google-auth` | Local password hashing and Google identity verification |
| Backend tooling | `httpx`, `pytest`, `ruff`, `mypy` | HTTP client, tests, linting, and type checking |

### Package installation

The [setup commands](#set-up-a-new-installation) install the locked packages from [package-lock.json](apps/web/package-lock.json) and [uv.lock](apps/backend/uv.lock). To update web dependencies, use `npm install` in `apps/web`. For browser tests, run `npx playwright install chromium` in `apps/web` or set `BROWSER_CHANNEL=chrome` to use installed Chrome.

## Clean installation on another machine

Complete the [installation commands](#set-up-a-new-installation) first. Run a dedicated local PostgreSQL cluster on loopback with PostGIS available. The PowerShell examples below use port 5432. Adjust the port and bootstrap username if your installation uses different settings.

### 1. Create the databases

Open a shell in the project root and connect with the local PostgreSQL bootstrap account.

```powershell
psql -h 127.0.0.1 -p 5432 -U postgres -d postgres
```

Run these commands once in psql. Choose a random password for `plantiq_app` at the hidden prompt.

```sql
CREATE ROLE plantiq_app LOGIN NOSUPERUSER NOBYPASSRLS;
\password plantiq_app
CREATE DATABASE plantiq_demo;
CREATE DATABASE plantiq_test;
\q
```

### 2. Apply migrations and seed the demo

From the project root, use the PostgreSQL bootstrap password for migration and seed commands. The seed command prompts for a separate demo login password of 16–256 characters.

```powershell
$databasePassword = [uri]::EscapeDataString((Read-Host 'PostgreSQL bootstrap password' -MaskInput))
$env:MIGRATION_URL = "postgresql+psycopg://postgres:${databasePassword}@127.0.0.1:5432/plantiq_demo"
Remove-Variable databasePassword
Set-Location apps/backend
uv run alembic upgrade head
uv run python -m plantiq.demo
Remove-Item Env:MIGRATION_URL
```

### 3. Start the API and web app

Open a PowerShell 7 terminal in the project root. Enter the `plantiq_app` password chosen in step 1.

```powershell
$databasePassword = [uri]::EscapeDataString((Read-Host 'plantiq_app password' -MaskInput))
$env:PLANTIQ_DATABASE_URL = "postgresql+psycopg://plantiq_app:${databasePassword}@127.0.0.1:5432/plantiq_demo"
Remove-Variable databasePassword
Set-Location apps/backend
uv run uvicorn plantiq.api:create_app --factory --host 127.0.0.1 --port 8100 --no-proxy-headers
```

Leave the API running. In another terminal at the project root, run `npm --prefix apps/web start` and open [the local workspace](http://127.0.0.1:3100). The web app forwards API requests to port 8100. For development with live updates, use `npm --prefix apps/web run dev` in place of the start command.

## Run the checks

| Check | Folder | Command |
|---|---|---|
| Frontend lint | `apps/web` | `npm run lint` |
| Frontend type checking | `apps/web` | `npm run typecheck` |
| Production build | `apps/web` | `npm run build` |
| Backend tests | `apps/backend` | `uv run pytest -q` |
| Browser tests | `apps/web` | `npm test` |

For backend tests, point `MIGRATION_URL` and `PLANTIQ_DATABASE_URL` to the empty `plantiq_test` database using their respective roles. For browser tests, leave the demo API and web servers running and set `DEMO_PASSWORD` privately to the demo login password.

For additional backend checks, run `uv run ruff check .`, `uv run ruff format --check .` and `uv run mypy` from `apps/backend`.

## Open the prepared Windows demo

Use two PowerShell 7 terminals (pwsh) in D:\PlantIQ. The local helper uses the ignored portable runtimes and loopback PostgreSQL cluster prepared on this workstation. It starts PostgreSQL when needed. If the servers are already listening, open the URL directly.

```powershell
# First terminal
pwsh -NoProfile -File .\scripts\local.ps1 api
# Second terminal
pwsh -NoProfile -File .\scripts\local.ps1 web
```

Visit [the local workspace](http://127.0.0.1:3100) using this exact origin. For the broadest demo access use `admin@example.test`. The machine-generated password is in the ignored local file `.local\demo.secret`. Keep it private. The [identity ADR](docs/adr/004-pilot-identity.md) lists the role matrix.

To use a personal Gmail or managed Workspace account, follow the [Google sign-in guide](docs/phases/google-sign-in.md). Create a Web client, then run `pwsh -NoProfile -File .\scripts\local.ps1 google` to configure the public ID and invite a demo analyst. Reload the login page. The password form accepts local PlantIQ credentials only.

Follow the [Gmail sender and recovery guide](docs/phases/password-recovery.md) to enable emailed codes for existing local passwords. Delivery is disabled by default. The screen starts in dark mode and remembers the theme and locale in browser cookies.

Run `pwsh -NoProfile -File .\scripts\local.ps1 test` for backend tests. Use the task `browser` for Playwright with installed Chrome while both servers run. Stop each terminal with Ctrl+C. Use `build` after changing the web client and before restarting it. Use `stop-database` after stopping the API to free memory.

## Project documentation

See the [Phase 3 data engineering plan](docs/phases/phase-3.md) for the local build, team responsibilities and acceptance checks.

| If you need to… | Read |
| --- | --- |
| Set up a new laptop | [Set up a new installation](#set-up-a-new-installation) · [Set up and run the local demo](#clean-installation-on-another-machine) |
| Resume the project | [Approved scope and decisions](PROJECT_CONTEXT.md) · [Working agreement](AGENTS.md) · [Changes](CHANGELOG.md) |
| Plan delivery | [Phases and acceptance criteria](ROADMAP.md) · [Phase 1 handoff](docs/phases/phase-1.md) · [Phase 2 handoff](docs/phases/phase-2.md) · [Commit guide](docs/phases/commit-guide.md) |
| Trace a decision across all 15 modules | [System boundaries and monorepo](docs/architecture/system.md) · [Data and agent contracts](docs/architecture/contracts.md) |
| Review trade-offs | [Architecture decisions](docs/adr/README.md) · [Runtime compatibility](docs/research/environment.md) · [Risk register](docs/research/risks.md) |
| Choose inputs and assess claims | [Data rights and coverage](docs/research/sources.md) · [Scientific evaluation and QA](docs/testing/strategy.md) · [Phase 0 checks](docs/testing/phase-0.md) |
| Prepare a pilot | [Infrastructure and cost scenarios](docs/architecture/deployment.md) · [Security](SECURITY.md) |
| Prepare a Devpost entry | [Nebius compliance and evidence](docs/hackathon/compliance.md) |

The standard provider profile makes no inference calls at startup. The hackathon profile is selected by PLANTIQ_PROFILE=hackathon. Its optional live probe requires separate authorization, a key, a model and a spending cap. Review the [competition constraints](docs/hackathon/compliance.md) first.

## First full workflow to prove

A planner opens a block with a vegetation alert. An agronomist checks image quality and weather before a forecast is used. The planner compares dispatch options under inventory, cost and risk limits. The reviewer sees the source dates, uncertainty and trade-offs, then approves or rejects a versioned proposal. An auditor can reconstruct the report in any supported language.

Use clearly labelled synthetic operations until the operator authorizes field records. Public imagery cannot establish actual yield, revenue or avoided emissions. The repository includes an [MIT license](LICENSE). Third-party data and assets need separate rights review.

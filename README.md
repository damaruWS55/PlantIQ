# PlantIQ

Integrated Plantation Industrial Intelligence Platform for Indonesia

**Phase 1 · 27 December 2026** — Local foundation with authentication, organization switching, an access log, a member directory and three locales. The two workspaces are synthetic. There is no public deployment, operational dataset or evaluated model.

The [revised roadmap](https://github.com/damaruWS55/PlantIQ/blob/phase-1/ROADMAP.md) reserves Phase 2 for UI/UX and frontend work. Implementation is deferred. Data engineering begins in Phase 3.

## Get the demo

The application source and lockfiles are on phase-1. Clone that branch or use its ZIP to follow the setup commands below.

Open the [Phase 1 source branch](https://github.com/damaruWS55/PlantIQ/tree/phase-1) or download the [Phase 1 ZIP](https://github.com/damaruWS55/PlantIQ/archive/refs/heads/phase-1.zip). Git users can clone `phase-1` using the command in [Install dependencies](#install-dependencies). The app runs locally on your computer.

The Phase 1 stack uses Next.js and TypeScript for the web app, FastAPI for the API, and PostgreSQL 17 with PostGIS 3.x for the database. PostgreSQL stores accounts, organization memberships, sessions and audit events. PostGIS stores geographic reference points and supports spatial queries. Alembic applies schema migrations. The demo runs against a local PostgreSQL server and requires no Supabase account.

PlantIQ will let plantation teams in Lampung and Bengkulu investigate crop conditions, estimate production, compare supply and transport plans, and review their financial and environmental effects. A person with the right authority decides whether to proceed.

## Start here

| If you need to… | Read |
| --- | --- |
| Set up a new laptop | [Install dependencies](#install-dependencies) · [Set up and run the local demo](#clean-installation-on-another-machine) |
| Resume the project | [Approved scope and decisions](https://github.com/damaruWS55/PlantIQ/blob/phase-1/PROJECT_CONTEXT.md) · [Working agreement](https://github.com/damaruWS55/PlantIQ/blob/phase-1/AGENTS.md) · [Changes](https://github.com/damaruWS55/PlantIQ/blob/phase-1/CHANGELOG.md) |
| Plan delivery | [Phases and acceptance criteria](https://github.com/damaruWS55/PlantIQ/blob/phase-1/ROADMAP.md) · [Phase 1 handoff](https://github.com/damaruWS55/PlantIQ/blob/phase-1/docs/phases/phase-1.md) · [Commit guide](https://github.com/damaruWS55/PlantIQ/blob/phase-1/docs/phases/commit-guide.md) |
| Trace a decision across all 15 modules | [System boundaries and monorepo](https://github.com/damaruWS55/PlantIQ/blob/phase-1/docs/architecture/system.md) · [Data and agent contracts](https://github.com/damaruWS55/PlantIQ/blob/phase-1/docs/architecture/contracts.md) |
| Review trade-offs | [Architecture decisions](https://github.com/damaruWS55/PlantIQ/blob/phase-1/docs/adr/README.md) · [Runtime compatibility](https://github.com/damaruWS55/PlantIQ/blob/phase-1/docs/research/environment.md) · [Risk register](https://github.com/damaruWS55/PlantIQ/blob/phase-1/docs/research/risks.md) |
| Choose inputs and assess claims | [Data rights and coverage](https://github.com/damaruWS55/PlantIQ/blob/phase-1/docs/research/sources.md) · [Scientific evaluation and QA](https://github.com/damaruWS55/PlantIQ/blob/phase-1/docs/testing/strategy.md) · [Phase 0 checks](https://github.com/damaruWS55/PlantIQ/blob/phase-1/docs/testing/phase-0.md) |
| Prepare a pilot | [Infrastructure and cost scenarios](https://github.com/damaruWS55/PlantIQ/blob/phase-1/docs/architecture/deployment.md) · [Security](https://github.com/damaruWS55/PlantIQ/blob/phase-1/SECURITY.md) |
| Prepare a Devpost entry | [Nebius compliance and evidence](https://github.com/damaruWS55/PlantIQ/blob/phase-1/docs/hackathon/compliance.md) |

## Install dependencies

### 1. Install the tools

| Tool | Version | Used for |
| --- | --- | --- |
| [Git](https://git-scm.com/install/) | Current release | Clone the repository |
| [Node.js with npm](https://nodejs.org/en/download) | 24.x | Install and run the web app |
| [uv](https://docs.astral.sh/uv/getting-started/installation/) and Python | Python 3.12 installed through uv | Install and run the API |
| [PostgreSQL](https://www.postgresql.org/download/) and [PostGIS](https://postgis.net/install/) | PostgreSQL 17 with compatible PostGIS 3.x | Run the API and database tests. Include the `psql` command-line client and enable the local PostgreSQL service. |

### 2. Clone the project and install packages

Open a new terminal after installing the tools. Run these commands one at a time. If you downloaded the ZIP, extract and open it first. If you already cloned PlantIQ, open the checkout on `phase-1`. In either case, continue from `node --version`.

```text
git clone --branch phase-1 https://github.com/damaruWS55/PlantIQ.git
cd PlantIQ
node --version
npm --version
uv --version
psql --version

cd apps/web
npm ci
cd ../..

cd apps/backend
uv python install 3.12
uv sync --locked
uv run python --version
cd ../..
```

`npm ci` and `uv sync --locked` install from the repository lockfiles. For automated QA, run `npx playwright install chromium` from `apps/web`. Installed Chrome also works when `BROWSER_CHANNEL` is set to `chrome`. Continue with [database setup and first launch](#clean-installation-on-another-machine).

## Open the prepared Windows demo

Use two PowerShell 7 terminals (pwsh) in D:\PlantIQ. The local helper uses the ignored portable runtimes and loopback PostgreSQL cluster prepared on this workstation. It starts PostgreSQL when needed. If the servers are already listening, open the URL directly.

```powershell
# First terminal
pwsh -NoProfile -File .\scripts\local.ps1 api
# Second terminal
pwsh -NoProfile -File .\scripts\local.ps1 web
```

Visit [the local workspace](http://127.0.0.1:3100) using this exact origin. For the broadest demo access use `admin@example.test`. The machine-generated password is in the ignored local file `.local\demo.secret`. Keep it private. The [identity ADR](https://github.com/damaruWS55/PlantIQ/blob/phase-1/docs/adr/004-pilot-identity.md) lists the role matrix.

To use a personal Gmail or managed Workspace account, follow the [Google sign-in guide](https://github.com/damaruWS55/PlantIQ/blob/phase-1/docs/phases/google-sign-in.md). Create a Web client, then run `pwsh -NoProfile -File .\scripts\local.ps1 google` to configure the public ID and invite a demo analyst. Reload the login page. The password form accepts local PlantIQ credentials only.

Follow the [Gmail sender and recovery guide](https://github.com/damaruWS55/PlantIQ/blob/phase-1/docs/phases/password-recovery.md) to enable emailed codes for existing local passwords. Delivery is disabled by default. The screen starts in dark mode and remembers the theme and locale in browser cookies.

Run `pwsh -NoProfile -File .\scripts\local.ps1 test` for backend tests. Use the task `browser` for Playwright with installed Chrome while both servers run. Stop each terminal with Ctrl+C. Use `build` after changing the web client and before restarting it. Use `stop-database` after stopping the API to free memory.

## Clean installation on another machine

Start with [Install dependencies](#install-dependencies). Run a dedicated local PostgreSQL cluster on loopback with PostGIS available. The PowerShell examples below use port 5432. Adjust the port and bootstrap username if your installation uses different settings.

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

Open another terminal in the project root and start the web app.

```powershell
Set-Location apps/web
npm run dev
```

Open [the local workspace](http://127.0.0.1:3100) and sign in as `admin@example.test` with the demo password from step 2. The web app forwards API requests to port 8100. To try the production build locally, use `npm run build` followed by `npm start` instead of the development server.

### 4. Run the checks

- **Backend** · In apps/backend, set both database URLs to the empty `plantiq_test` database using their respective roles. Run `uv run pytest -q`, `uv run ruff check .`, `uv run ruff format --check .` and `uv run mypy`. The test suite migrates and tears down its test tables.
- **Frontend** · In apps/web, run `npm run lint`, `npm run typecheck` and `npm run build`.
- **Browser** · Keep both demo servers running. In apps/web, install Chromium with `npx playwright install chromium`, set the `DEMO_PASSWORD` environment variable to the demo login password and run `npm test`. Set `BROWSER_CHANNEL` to `chrome` to use an installed Chrome browser.


The standard provider profile makes no inference calls at startup. The hackathon profile is selected by PLANTIQ_PROFILE=hackathon. Its optional live probe requires separate authorization, a key, a model and a spending cap. Review the [competition constraints](https://github.com/damaruWS55/PlantIQ/blob/phase-1/docs/hackathon/compliance.md) first.

## First full workflow to prove

A planner opens a block with a vegetation alert. An agronomist checks image quality and weather before a forecast is used. The planner compares dispatch options under inventory, cost and risk limits. The reviewer sees the source dates, uncertainty and trade-offs, then approves or rejects a versioned proposal. An auditor can reconstruct the report in any supported language.

Use clearly labelled synthetic operations until the operator authorizes field records. Public imagery cannot establish actual yield, revenue or avoided emissions. The repository includes an [MIT license](https://github.com/damaruWS55/PlantIQ/blob/phase-1/LICENSE). Third-party data and assets need separate rights review.

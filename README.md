# PlantIQ

PlantIQ is a decision-support workspace for plantation and agribusiness teams in Indonesia. The local demo uses synthetic workspaces for Lampung and Bengkulu.

Phase 1 includes local and Google sign-in, organization switching, role-based access, an audit log, and an interface in Indonesian, English, and Simplified Chinese. Phase 2 is planned for UI/UX and frontend work. See the [project roadmap](https://github.com/damaruWS55/PlantIQ/blob/phase-1/ROADMAP.md).

## Download the source code

The demo source is on the [`phase-1` branch](https://github.com/damaruWS55/PlantIQ/tree/phase-1).

```bash
git clone --branch phase-1 https://github.com/damaruWS55/PlantIQ.git
cd PlantIQ
```

You can also [download the Phase 1 ZIP](https://github.com/damaruWS55/PlantIQ/archive/refs/heads/phase-1.zip), extract it, and open the extracted folder in your terminal.

## System requirements

| Tool | Version | Purpose |
|---|---|---|
| [Git](https://git-scm.com/install/) | Current release | Clone the source and manage changes |
| [Node.js and npm](https://nodejs.org/en/download) | Node.js 24.x | Install and run the frontend |
| [uv](https://docs.astral.sh/uv/getting-started/installation/) and Python | Python 3.12 | Install and run the backend |
| [PostgreSQL](https://www.postgresql.org/download/) | 17.x | Store accounts, memberships, sessions, and audit events |
| [PostGIS](https://postgis.net/install/) | 3.x compatible with PostgreSQL 17 | Store geographic data and support spatial queries |
| Playwright Chromium or Chrome | Installed for browser testing | Run automated QA tests |

The demo runs on a local PostgreSQL server with PostGIS. A Supabase account is optional for future hosting and is not required for this setup.

## Project dependencies

| Area | Packages | Purpose |
|---|---|---|
| Frontend | `next`, `react`, `react-dom` | Application framework and interface |
| Languages | `next-intl` | Translations and locale-aware formatting |
| Styling and icons | `tailwindcss`, `@tailwindcss/postcss`, `lucide-react` | Styles and icons |
| Frontend tooling | `typescript`, `eslint`, `eslint-config-next`, `@types/*` | Type checking, linting, and type definitions |
| Browser QA | `@playwright/test` | Automated browser tests |
| Backend API | `fastapi`, `uvicorn`, `pydantic-settings` | API server and configuration |
| Database access | `sqlalchemy`, `psycopg`, `alembic` | Database connections and migrations |
| Authentication | `argon2-cffi`, `google-auth` | Local password hashing and Google identity verification |
| Backend tooling | `httpx`, `pytest`, `ruff`, `mypy` | HTTP client, tests, linting, and type checking |

## Install dependencies

### Frontend

From the project folder, run:

```bash
cd apps/web
npm install
```

`npm install` installs all frontend dependencies listed in `package.json` in one command. For a clean installation that uses the checked-in lockfile exactly, use `npm ci`.

### Backend

Open a terminal in the project folder and run:

```bash
cd apps/backend
uv python install 3.12
uv sync --locked
```

`uv sync --locked` installs the backend dependencies from `uv.lock`.

### Browser QA

From `apps/web`, install Chromium for Playwright:

```bash
npx playwright install chromium
```

## Set up the local database

Start PostgreSQL locally and make sure PostGIS is installed for that server. The examples below use port `5432` and the bootstrap user `postgres`.

```powershell
psql -h 127.0.0.1 -p 5432 -U postgres -d postgres
```

In `psql`, run the following once. Choose a password for the restricted `plantiq_app` role at the prompt.

```sql
CREATE ROLE plantiq_app LOGIN NOSUPERUSER NOBYPASSRLS;
\password plantiq_app
CREATE DATABASE plantiq_demo;
CREATE DATABASE plantiq_test;
\q
```

From the project folder, run the migrations and seed the demo. Enter the PostgreSQL bootstrap password when prompted. The seed command asks for a separate demo login password of 16–256 characters.

```powershell
Set-Location apps/backend
$databasePassword = [uri]::EscapeDataString((Read-Host 'PostgreSQL bootstrap password' -MaskInput))
$env:MIGRATION_URL = "postgresql+psycopg://postgres:${databasePassword}@127.0.0.1:5432/plantiq_demo"
Remove-Variable databasePassword

uv run alembic upgrade head
uv run python -m plantiq.demo
Remove-Item Env:MIGRATION_URL
```

## Run PlantIQ

### Terminal 1 · Backend

From the project folder, enter the password you created for `plantiq_app`.

```powershell
Set-Location apps/backend
$databasePassword = [uri]::EscapeDataString((Read-Host 'plantiq_app password' -MaskInput))
$env:PLANTIQ_DATABASE_URL = "postgresql+psycopg://plantiq_app:${databasePassword}@127.0.0.1:5432/plantiq_demo"
Remove-Variable databasePassword

uv run uvicorn plantiq.api:create_app --factory --host 127.0.0.1 --port 8100 --no-proxy-headers
```

### Terminal 2 · Frontend

From the project folder, run:

```bash
cd apps/web
npm run dev
```

Open [PlantIQ](http://127.0.0.1:3100). Use one of these local demo accounts with the password chosen in `python -m plantiq.demo`.

| Demo account | Lampung | Bengkulu |
|---|---|---|
| `admin@example.test` | Administrator | Analyst |
| `audit@example.test` | Auditor | No access |
| `analyst@example.test` | No access | Analyst |

For personal Google accounts, follow the [Google sign-in and invitation guide](https://github.com/damaruWS55/PlantIQ/blob/phase-1/docs/phases/google-sign-in.md).

## Run the checks

| Check | Folder | Command |
|---|---|---|
| Frontend lint | `apps/web` | `npm run lint` |
| Frontend type checking | `apps/web` | `npm run typecheck` |
| Production build | `apps/web` | `npm run build` |
| Backend tests | `apps/backend` | `uv run pytest -q` |
| Browser tests | `apps/web` | `npm test` |

For backend tests, point `MIGRATION_URL` and `PLANTIQ_DATABASE_URL` to the empty `plantiq_test` database using their respective roles. For browser tests, leave the demo API and web servers running and set `DEMO_PASSWORD` privately to the demo login password.

## Project documentation

| Topic | Link |
|---|---|
| Project scope and architecture | [Project context](https://github.com/damaruWS55/PlantIQ/blob/phase-1/PROJECT_CONTEXT.md) |
| Current implementation and test evidence | [Phase 1 handoff](https://github.com/damaruWS55/PlantIQ/blob/phase-1/docs/phases/phase-1.md) |
| Delivery phases and acceptance criteria | [Roadmap](https://github.com/damaruWS55/PlantIQ/blob/phase-1/ROADMAP.md) |
| Branch, commit, and push workflow | [Commit guide](https://github.com/damaruWS55/PlantIQ/blob/phase-1/docs/phases/commit-guide.md) |
| License | [MIT License](https://github.com/damaruWS55/PlantIQ/blob/main/LICENSE) |
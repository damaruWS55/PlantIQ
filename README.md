# PlantIQ

Integrated Plantation Industrial Intelligence Platform for Indonesia

**Phase 1 · 27 December 2026** — Local foundation with authentication, organization switching, an access log, a member directory and three locales. The two workspaces are synthetic. There is no public deployment, operational dataset or evaluated model.

The [revised roadmap](ROADMAP.md) reserves Phase 2 for UI/UX and frontend work. Implementation is deferred. Data engineering begins in Phase 3.

PlantIQ will let plantation teams in Lampung and Bengkulu investigate crop conditions, estimate production, compare supply and transport plans, and review their financial and environmental effects. A person with the right authority decides whether to proceed.

## Start here

| If you need to… | Read |
| --- | --- |
| Resume the project | [Approved scope and decisions](PROJECT_CONTEXT.md) · [Working agreement](AGENTS.md) · [Changes](CHANGELOG.md) |
| Plan delivery | [Phases and acceptance criteria](ROADMAP.md) · [Phase 1 handoff](docs/phases/phase-1.md) · [Commit guide](docs/phases/commit-guide.md) |
| Trace a decision across all 15 modules | [System boundaries and monorepo](docs/architecture/system.md) · [Data and agent contracts](docs/architecture/contracts.md) |
| Review trade-offs | [Architecture decisions](docs/adr/README.md) · [Runtime compatibility](docs/research/environment.md) · [Risk register](docs/research/risks.md) |
| Choose inputs and assess claims | [Data rights and coverage](docs/research/sources.md) · [Scientific evaluation and QA](docs/testing/strategy.md) · [Phase 0 checks](docs/testing/phase-0.md) |
| Prepare a pilot | [Infrastructure and cost scenarios](docs/architecture/deployment.md) · [Security](SECURITY.md) |
| Prepare a Devpost entry | [Nebius compliance and evidence](docs/hackathon/compliance.md) |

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

## Clean installation on another machine

Use Python 3.12 with uv, Node 24 with npm, PostgreSQL 17 and compatible PostGIS 3.x binaries. Run a private local cluster on loopback. Use a dedicated, empty cluster for this demo. Do not connect the setup or test commands to an operational database.

1. As the PostgreSQL bootstrap administrator, run these commands in psql. Choose a random local password at the prompt. The bootstrap account must be able to install PostGIS and seed tables with forced RLS. Never use it to serve HTTP.

```sql
CREATE ROLE plantiq_app LOGIN NOSUPERUSER NOBYPASSRLS;
\password plantiq_app
CREATE DATABASE plantiq_demo;
CREATE DATABASE plantiq_test;
```

2. Supply environment variables privately in the appropriate terminal. Use SQLAlchemy URLs of the form `postgresql+psycopg://USER:ENCODED_PASSWORD@127.0.0.1:PORT/DATABASE`. Set `MIGRATION_URL` to the bootstrap connection for migrations or tests. Set `PLANTIQ_DATABASE_URL` to the plantiq_app connection. The settings are read from the process environment. No secrets file is loaded automatically.
3. From apps/backend run `uv sync --locked`. With both URLs pointing to plantiq_test run `uv run pytest -q`. The suite migrates up/down/up and removes test tables at exit. Use `uv run ruff check .`, `uv run ruff format --check .` and `uv run mypy` for static checks.
4. Switch both URLs to plantiq_demo. Run `uv run alembic upgrade head` and `uv run python -m plantiq.demo` once. Enter a unique local demo password at the hidden prompt. In a separate terminal with only the runtime URL, start `uv run uvicorn plantiq.api:create_app --factory --host 127.0.0.1 --port 8100 --no-proxy-headers` from apps/backend.
5. From apps/web run `npm ci`, `npm run lint`, `npm run typecheck`, `npm run build` and `npm start`. Use `npm run dev` during active development. The web server forwards same-origin API requests to port 8100.
6. For browser checks set DEMO_PASSWORD privately to the demo password in the test process, install Chromium via `npx playwright install chromium` and run `npm test` from apps/web. Alternatively set BROWSER_CHANNEL to chrome for an installed Chrome browser.

The standard provider profile makes no inference calls at startup. The hackathon profile is selected by PLANTIQ_PROFILE=hackathon. Its optional live probe requires separate authorization, a key, a model and a spending cap. Review the [competition constraints](docs/hackathon/compliance.md) first.

## First full workflow to prove

A planner opens a block with a vegetation alert. An agronomist checks image quality and weather before a forecast is used. The planner compares dispatch options under inventory, cost and risk limits. The reviewer sees the source dates, uncertainty and trade-offs, then approves or rejects a versioned proposal. An auditor can reconstruct the report in any supported language.

Use clearly labelled synthetic operations until the operator authorizes field records. Public imagery cannot establish actual yield, revenue or avoided emissions. The repository includes an [MIT license](LICENSE). Third-party data and assets need separate rights review.

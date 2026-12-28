## Installation

Install [Git](https://git-scm.com/install/), [Node.js 24 with npm](https://nodejs.org/en/download), and [uv](https://docs.astral.sh/uv/getting-started/installation/) on your computer. For the full demo, install [PostgreSQL 17](https://www.postgresql.org/download/) with [PostGIS 3.x](https://postgis.net/install/).

Open PowerShell 7 and paste the entire block below. It clones the application, installs Python 3.12 and all backend dependencies, installs all frontend dependencies, and downloads Chromium for QA tests.

```powershell
& {
    $ErrorActionPreference = "Stop"
    $PSNativeCommandUseErrorActionPreference = $true

    git clone --branch phase-1 https://github.com/damaruWS55/PlantIQ.git
    Set-Location PlantIQ/apps/backend
    uv python install 3.12
    uv sync --locked

    Set-Location ../web
    npm ci
    npx playwright install chromium

    Set-Location ../..
}
```

For a manual download, get the [Phase 1 ZIP](https://github.com/damaruWS55/PlantIQ/archive/refs/heads/phase-1.zip). Open the extracted folder in PowerShell, omit the `git clone` line, and change `Set-Location PlantIQ/apps/backend` to `Set-Location apps/backend`.

### Database and first launch

PlantIQ uses a local PostgreSQL 17 database with PostGIS 3.x. The demo requires no Supabase account. Follow the [database and launch guide](https://github.com/damaruWS55/PlantIQ/blob/phase-1/README.md#clean-installation-on-another-machine) to create the databases, apply migrations, seed the demo accounts, and start the servers. Then open [PlantIQ](http://127.0.0.1:3100).
# Convenience launcher for the existing portable Windows installation.
param([ValidateSet("database","api","api-mail","web","test","browser","build","google","stop-database")]
      [string]$Task = "database")

$ErrorActionPreference = "Stop"
$root = Split-Path $PSScriptRoot -Parent
$local = Join-Path $root ".local"
if (!(Test-Path "$local\pgsql\bin\pg_ctl.exe")) {
    throw "Portable runtime missing. See README for the clean machine setup."
}
$env:Path = "$local\node;$local\pgsql\bin;$env:Path"
$env:TEMP = "$local\tmp"
$env:TMP = $env:TEMP
$env:UV_CACHE_DIR = "$local\uv-cache"
$env:UV_PYTHON_INSTALL_DIR = "$local\python"
$env:UV_PYTHON_PREFERENCE = "only-managed"
$env:npm_config_cache = "$local\npm-cache"
$env:NEXT_TELEMETRY_DISABLED = "1"

if ($Task -eq "stop-database") {
    pg_ctl stop -D "$local\pgdata" -m fast -w
    exit $LASTEXITCODE
}
if ($Task -in "database","api","api-mail","test","google") {
    pg_ctl status -D "$local\pgdata" *> $null
    if ($LASTEXITCODE -ne 0) {
        pg_ctl start -D "$local\pgdata" -l "$local\postgres.log" -w
        if ($LASTEXITCODE -ne 0) { throw "PostgreSQL did not start" }
    }
    if ($Task -eq "database") { return }
    Set-Location "$root\apps\backend"
    $db = if ($Task -eq "test") { "plantiq_test" } else { "plantiq" }
    $neonUrl = Join-Path $local "neon-runtime\backend.url"
    if ($Task -in "api","api-mail" -and (Test-Path -LiteralPath $neonUrl)) {
        $env:PLANTIQ_DATABASE_URL = (Get-Content -LiteralPath $neonUrl -Raw).Trim()
    } else {
        $env:PLANTIQ_DATABASE_URL = "postgresql+psycopg://plantiq_app:$(Get-Content "$local\app.secret")@127.0.0.1:55432/$db"
    }
    $env:PLANTIQ_GOOGLE_CLIENT_FILE = "$local\google-client-id"
    if ($Task -in "test","google") {
        $env:MIGRATION_URL = "postgresql+psycopg://postgres:$(Get-Content "$local\owner.secret")@127.0.0.1:55432/$db"
        if ($Task -eq "test") {
            Remove-Item Env:PLANTIQ_GOOGLE_CLIENT_FILE,Env:PLANTIQ_GOOGLE_CLIENT_ID -ErrorAction SilentlyContinue
            $env:UV_PROJECT_ENVIRONMENT = "$local\pipeline-env"
            uv run --locked --extra pipeline pytest -q
        } else {
            uv run --frozen alembic upgrade head
            if ($LASTEXITCODE -ne 0) { throw "Migration failed" }
            uv run --frozen python -m plantiq.google_login
        }
    } else {
        Remove-Item Env:MIGRATION_URL -ErrorAction SilentlyContinue
        if ($Task -eq "api-mail") {
            $env:PLANTIQ_GMAIL_SENDER = (Read-Host "Gmail sender address").Trim()
            $env:PLANTIQ_GMAIL_APP_PASSWORD = (Read-Host "Gmail app password" -MaskInput) -replace "\s", ""
            if (!$env:PLANTIQ_GMAIL_SENDER -or !$env:PLANTIQ_GMAIL_APP_PASSWORD) {
                throw "A sender and an app password are required"
            }
        }
        uv run --frozen uvicorn plantiq.api:create_app --factory --host 127.0.0.1 --port 8100 --no-proxy-headers
    }
} else {
    Set-Location "$root\apps\web"
    switch ($Task) {
        "web" { npm run start }
        "build" { npm run build }
        "browser" {
            $env:BROWSER_CHANNEL = "chrome"
            $env:DEMO_PASSWORD = Get-Content "$local\demo.secret"
            npm test
        }
    }
}
exit $LASTEXITCODE

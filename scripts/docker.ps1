# Use the dedicated local WSL 2 distro. No public endpoints or system startup tasks.
param([ValidateSet("start","stop","status","backfill","qa")][string]$Task="status")
$ErrorActionPreference = "Stop"
$root = Split-Path $PSScriptRoot -Parent
$distribution = "PlantIQ-Docker"
$context = @("-d", $distribution, "--cd", $root, "--exec")
function Test-PlantIQDocker {
    # Windows PowerShell 5.1 can treat redirected native stderr as a terminating error.
    $ErrorActionPreference = "Continue"
    & wsl.exe @context docker info --format "{{.ServerVersion}}" *> $null
    return $LASTEXITCODE -eq 0
}
if (!(Test-PlantIQDocker)) {
    if ($Task -ne "start") { throw "Docker Engine is stopped. Run the start command first." }
    Start-Process -FilePath "wsl.exe" -ArgumentList "-d PlantIQ-Docker --exec dockerd --log-level=warn" -WindowStyle Hidden
    $deadline = (Get-Date).AddSeconds(60)
    while (!(Test-PlantIQDocker)) {
        if ((Get-Date) -gt $deadline) { throw "Docker Engine did not start." }
        Start-Sleep -Seconds 2
    }
}
$compose = $context + @("sh","scripts/compose-demo.sh")
switch ($Task) {
    "start" { & wsl.exe @compose up -d --build --wait --wait-timeout 180 }
    "stop" { & wsl.exe @compose stop }
    "status" { & wsl.exe @compose ps -a }
    "backfill" { & wsl.exe @compose exec -T worker python -m pipelines.weather --backfill }
    "qa" { & wsl.exe @compose exec -T worker python -m pipelines.report }
}
exit $LASTEXITCODE

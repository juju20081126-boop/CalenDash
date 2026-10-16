# Rebuilds CalenDash from this folder and installs it over the desktop app.
# The build runs first, so a failed build leaves the installed app untouched.
$projectDir = $PSScriptRoot
$installedExe = Join-Path $env:LOCALAPPDATA "Programs\calendash\CalenDash.exe"

Set-Location $projectDir

Write-Host "Updating CalenDash..." -ForegroundColor Cyan

if (-not (Get-Command node -ErrorAction SilentlyContinue)) {
    Write-Host "Updating needs Node.js (free). Install the LTS version from https://nodejs.org and run this again." -ForegroundColor Red
    Start-Process "https://nodejs.org"
    exit 1
}

if (-not (Test-Path (Join-Path $projectDir "node_modules"))) {
    Write-Host "  First run: installing dependencies. This takes a minute..." -ForegroundColor DarkYellow
    & npm.cmd install
    if ($LASTEXITCODE -ne 0) { Write-Host "npm install failed - see the messages above." -ForegroundColor Red; exit 1 }
}

$version = (Get-Content (Join-Path $projectDir "package.json") -Raw | ConvertFrom-Json).version
$installer = Join-Path $projectDir "release\CalenDash Setup $version.exe"

# 1. Build the installer while the app keeps running (a minute or two).
Write-Host "  Building CalenDash $version (your app stays open meanwhile)..." -ForegroundColor DarkGray
& npm.cmd run dist
if ($LASTEXITCODE -ne 0 -or -not (Test-Path $installer)) {
    Write-Host "`nThe build failed - see the messages above. Your installed CalenDash was not changed." -ForegroundColor Red
    exit 1
}

# 2. Close the app the way the X button does, so it saves and stops its helpers.
$running = @(Get-Process -Name CalenDash -ErrorAction SilentlyContinue | Where-Object { $_.Path -eq $installedExe })
if ($running.Count -gt 0) {
    Write-Host "  Closing CalenDash..." -ForegroundColor DarkGray
    $running | ForEach-Object { if ($_.MainWindowHandle -ne 0) { $_.CloseMainWindow() | Out-Null } }
    for ($i = 0; $i -lt 20; $i++) {
        if (-not (Get-Process -Name CalenDash -ErrorAction SilentlyContinue | Where-Object { $_.Path -eq $installedExe })) { break }
        Start-Sleep -Milliseconds 500
    }
    # Still open after 10 seconds: close it for good.
    Get-Process -Name CalenDash -ErrorAction SilentlyContinue | Where-Object { $_.Path -eq $installedExe } |
        Stop-Process -Force -ErrorAction SilentlyContinue
}

# 3. Install over the old version without any prompts.
Write-Host "  Installing..." -ForegroundColor DarkGray
$setup = Start-Process -FilePath $installer -ArgumentList "/S" -Wait -PassThru
if ($setup.ExitCode -ne 0 -or -not (Test-Path $installedExe)) {
    Write-Host "`nThe installer stopped with code $($setup.ExitCode). Try running it yourself: $installer" -ForegroundColor Red
    exit 1
}

# 4. Open the updated app.
Start-Process $installedExe
Write-Host "`nCalenDash $version is installed and open." -ForegroundColor Green

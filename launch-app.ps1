$projectDir = $PSScriptRoot
$port = 5173
$url = "http://localhost:$port"

Set-Location $projectDir

Write-Host "Starting CalenDash..." -ForegroundColor Cyan

if (-not (Get-Command node -ErrorAction SilentlyContinue)) {
    Write-Host "CalenDash needs Node.js (free). Install the LTS version from https://nodejs.org and run this again." -ForegroundColor Red
    Start-Process "https://nodejs.org"
    exit 1
}

if (-not (Test-Path (Join-Path $projectDir "node_modules"))) {
    Write-Host "  First run: installing dependencies. This takes a minute..." -ForegroundColor DarkYellow
    & npm.cmd install
    if ($LASTEXITCODE -ne 0) { Write-Host "npm install failed - see the messages above." -ForegroundColor Red; exit 1 }
}

# Stop a previous instance still holding the port
Get-NetTCPConnection -LocalPort $port -State Listen -ErrorAction SilentlyContinue |
    ForEach-Object {
        Write-Host "  Freeing port $port from a previous instance (PID $($_.OwningProcess))..." -ForegroundColor DarkYellow
        Stop-Process -Id $_.OwningProcess -Force -ErrorAction SilentlyContinue
    }

# Build the app (a few seconds). If that fails, the dev server still opens CalenDash.
Write-Host "  Building CalenDash..." -ForegroundColor DarkGray
& npm.cmd run build
if ($LASTEXITCODE -eq 0) {
    $viteArgs = "vite preview --port $port --strictPort"
} else {
    Write-Host "  The build failed - see the messages above. Starting in development mode instead." -ForegroundColor Yellow
    $viteArgs = "vite --port $port --strictPort"
}

$vite = Start-Process -FilePath "npx.cmd" -ArgumentList $viteArgs -PassThru -NoNewWindow

# Wait until the server actually accepts connections, then open the browser
$opened = $false
for ($i = 0; $i -lt 120; $i++) {
    try {
        Invoke-WebRequest $url -UseBasicParsing -TimeoutSec 2 | Out-Null
        $opened = $true
        break
    } catch {
        Start-Sleep -Milliseconds 500
    }
}

if ($opened) {
    Start-Process $url
    Write-Host "`nCalenDash is running at $url" -ForegroundColor Green
    Write-Host "Close this window or press Ctrl+C to stop." -ForegroundColor Yellow
} else {
    Write-Host "`nServer did not start within 60s - check the output above." -ForegroundColor Red
}

$vite.WaitForExit()

$projectDir = "C:\Users\justi\AI powered Calander"
$url = "http://localhost:5173"

Set-Location $projectDir

Write-Host "Starting CalenDash..." -ForegroundColor Cyan

$vite = Start-Process -WindowStyle Normal -FilePath "npx.cmd" -ArgumentList "vite --port 5173 --strictPort" -PassThru -NoNewWindow

Start-Sleep 10

Start-Process $url

Write-Host "`nCalenDash is running at $url" -ForegroundColor Green
Write-Host "Close this window or press Ctrl+C to stop." -ForegroundColor Yellow

$vite.WaitForExit()

@echo off
setlocal
title CalenDash - Calendar and Tasks
cd /d "%~dp0"

set PORT=5173
set URL=http://localhost:%PORT%

echo Starting CalenDash...

rem --- If a previous run is still holding the port, stop it ---
for /f "tokens=5" %%p in ('netstat -ano ^| findstr /r /c:":%PORT% .*LISTENING"') do (
    echo   Freeing port %PORT% from a previous instance ^(PID %%p^)...
    taskkill /f /pid %%p >nul 2>&1
)

rem --- Open the browser only once the server actually accepts connections ---
start "" /b powershell -NoProfile -WindowStyle Hidden -Command "for ($i=0; $i -lt 120; $i++) { try { Invoke-WebRequest 'http://localhost:5173' -UseBasicParsing -TimeoutSec 2 | Out-Null; Start-Process 'http://localhost:5173'; break } catch { Start-Sleep -Milliseconds 500 } }"

rem --- Run the dev server in this window (Ctrl+C to stop) ---
call npx vite --port %PORT% --strictPort

echo.
echo CalenDash stopped.
pause

@echo off
setlocal
title CalenDash - Calendar and Tasks
cd /d "%~dp0"

set PORT=5173
set URL=http://localhost:%PORT%

echo Starting CalenDash...

rem --- Node.js is required; point people to it if it's missing ---
where node >nul 2>&1
if errorlevel 1 (
    echo.
    echo   CalenDash needs Node.js ^(free^). Install the LTS version from https://nodejs.org
    echo   then double-click this file again.
    start "" https://nodejs.org
    pause
    exit /b 1
)

rem --- First run: install dependencies ---
if not exist "node_modules\" (
    echo   First run: installing dependencies. This takes a minute...
    call npm install
    if errorlevel 1 (
        echo   npm install failed - see the messages above.
        pause
        exit /b 1
    )
)

rem --- If a previous run is still holding the port, stop it ---
for /f "tokens=5" %%p in ('netstat -ano ^| findstr /r /c:":%PORT% .*LISTENING"') do (
    echo   Freeing port %PORT% from a previous instance ^(PID %%p^)...
    taskkill /f /pid %%p >nul 2>&1
)

rem --- Build the app (a few seconds). If that fails, the dev server still opens CalenDash ---
echo   Building CalenDash...
set MODE=preview
call npm run build
if errorlevel 1 (
    echo.
    echo   The build failed - see the messages above. Starting in development mode instead.
    set MODE=dev
)

rem --- Open the browser only once the server actually accepts connections ---
start "" /b powershell -NoProfile -WindowStyle Hidden -Command "for ($i=0; $i -lt 120; $i++) { try { Invoke-WebRequest 'http://localhost:5173' -UseBasicParsing -TimeoutSec 2 | Out-Null; Start-Process 'http://localhost:5173'; break } catch { Start-Sleep -Milliseconds 500 } }"

rem --- Serve CalenDash in this window (Ctrl+C to stop) ---
echo.
echo   CalenDash is running at %URL% - keep this window open while you use it.
if "%MODE%"=="preview" (
    call npx vite preview --port %PORT% --strictPort
) else (
    call npx vite --port %PORT% --strictPort
)

echo.
echo CalenDash stopped.
pause

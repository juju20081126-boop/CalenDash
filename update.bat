@echo off
rem Update CalenDash - rebuilds the desktop app from this folder and installs it.
title Update CalenDash
cd /d "%~dp0"
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0update-app.ps1"
if errorlevel 1 (
    echo.
    pause
    exit /b 1
)
timeout /t 5

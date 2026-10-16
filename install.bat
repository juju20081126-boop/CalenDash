@echo off
setlocal EnableDelayedExpansion
title CalenDash Installer
cd /d "%~dp0"

echo.
echo ====================================================
echo             CalenDash Installer
echo ====================================================
echo.

rem Check if Node.js is installed
where node >nul 2>&1
if errorlevel 1 (
    echo [!] Node.js is required to install and run CalenDash, but was not found.
    echo.
    where winget >nul 2>&1
    if not errorlevel 1 (
        set /p INSTALL_NODE="Would you like to install Node.js automatically via winget now? [Y/N]: "
        if /i "!INSTALL_NODE!"=="Y" (
            echo Installing Node.js LTS via winget...
            winget install OpenJS.NodeJS.LTS --silent --accept-package-agreements --accept-source-agreements
            echo.
            echo Node.js installation completed. Please restart this installer so your PATH updates.
            pause
            exit /b 0
        )
    )
    echo Opening https://nodejs.org in your browser.
    echo Please download and install the LTS version, then double-click install.bat again.
    start "" https://nodejs.org
    pause
    exit /b 1
)

rem Launch interactive installer
node scripts\install.mjs
if errorlevel 1 (
    pause
    exit /b %errorlevel%
)

pause

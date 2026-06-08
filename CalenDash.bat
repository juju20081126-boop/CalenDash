@echo off
title CalenDash — Calendar & Tasks
cd /d "%~dp0"
echo Starting CalenDash...
start http://localhost:5173
npm run dev
pause

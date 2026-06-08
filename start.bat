@echo off
cd /d "C:\Users\justi\AI powered Calander"
echo Starting CalenDash...
echo.
start "" http://localhost:5173
npx vite --port 5173 --strictPort
pause

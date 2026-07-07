@echo off
TITLE D&D Pharmacy - Admin Dashboard Launcher
COLOR 0E
cd /d "%~dp0"

echo =======================================================
echo     D&D PHARMACY - STARTING ADMIN DASHBOARD...
echo =======================================================
echo.
echo [1/2] Starting Backend API Server (Port 5000)...
start "API Server (5000)" cmd /k npm run dev:api

echo [2/2] Starting Admin Dashboard Frontend (Port 5174)...
start "Admin Dashboard (5174)" cmd /k npm run dev:admin

echo.
echo Waiting 5 seconds for servers to initialize...
timeout /t 5 /nobreak > nul

echo Opening Admin Dashboard in your default browser...
start http://localhost:5174

echo.
echo =======================================================
echo  ADMIN DASHBOARD STARTED SUCCESSFULLY!
echo  Admin: http://localhost:5174
echo  API:   http://localhost:5000/api/health
echo =======================================================
echo.
echo Press any key to close this launcher window...
pause > nul

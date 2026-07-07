@echo off
TITLE D&D Pharmacy - Platform Launcher
COLOR 0A
cd /d "%~dp0"

echo =======================================================
echo     D&D PHARMACY - STARTING ALL SERVICES...
echo =======================================================
echo.
echo [1/3] Starting Backend API Server (Port 5000)...
start "API Server (5000)" cmd /k npm run dev:api

echo [2/3] Starting Customer Store Frontend (Port 5173)...
start "Customer Store (5173)" cmd /k npm run dev:store

echo [3/3] Starting Admin Dashboard Frontend (Port 5174)...
start "Admin Dashboard (5174)" cmd /k npm run dev:admin

echo.
echo Waiting 5 seconds for servers to initialize...
timeout /t 5 /nobreak > nul

echo Opening applications in your default browser...
start http://localhost:5173
start http://localhost:5174

echo.
echo =======================================================
echo  ALL SERVICES STARTED SUCCESSFULLY!
echo  Store: http://localhost:5173
echo  Admin: http://localhost:5174
echo  API:   http://localhost:5000/api/health
echo =======================================================
echo.
echo Press any key to close this launcher window (servers will keep running in their own windows)...
pause > nul

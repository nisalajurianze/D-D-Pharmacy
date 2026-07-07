@echo off
TITLE D&D Pharmacy - Customer Store Launcher
COLOR 0B
cd /d "%~dp0"

echo =======================================================
echo     D&D PHARMACY - STARTING CUSTOMER STORE...
echo =======================================================
echo.
echo [1/2] Starting Backend API Server (Port 5000)...
start "API Server (5000)" cmd /k npm run dev:api

echo [2/2] Starting Customer Store Frontend (Port 5173)...
start "Customer Store (5173)" cmd /k npm run dev:store

echo.
echo Waiting 5 seconds for servers to initialize...
timeout /t 5 /nobreak > nul

echo Opening Customer Store in your default browser...
start http://localhost:5173

echo.
echo =======================================================
echo  CUSTOMER STORE STARTED SUCCESSFULLY!
echo  Store: http://localhost:5173
echo  API:   http://localhost:5000/api/health
echo =======================================================
echo.
echo Press any key to close this launcher window...
pause > nul

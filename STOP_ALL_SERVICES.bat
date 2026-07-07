@echo off
TITLE D&D Pharmacy - Stop All Services
COLOR 0C
echo =======================================================
echo     D&D PHARMACY - STOPPING ALL RUNNING SERVICES...
echo =======================================================
echo.
echo Terminating processes on Port 5000 (API Server)...
for /f "tokens=5" %%a in ('netstat -aon ^| findstr :5000') do (
    taskkill /f /pid %%a 2>nul
)

echo Terminating processes on Port 5173 (Customer Store)...
for /f "tokens=5" %%a in ('netstat -aon ^| findstr :5173') do (
    taskkill /f /pid %%a 2>nul
)

echo Terminating processes on Port 5174 (Admin Dashboard)...
for /f "tokens=5" %%a in ('netstat -aon ^| findstr :5174') do (
    taskkill /f /pid %%a 2>nul
)

echo.
echo =======================================================
echo  ALL D&D PHARMACY SERVICES HAVE BEEN STOPPED!
echo =======================================================
echo.
echo Press any key to close this window...
pause > nul

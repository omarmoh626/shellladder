@echo off
rem ShellLadder: start (builds only on first run) and open the page. Safe to run again.
setlocal
cd /d "%~dp0\.."
echo.
echo ShellLadder - starting
docker info >nul 2>&1
if errorlevel 1 (
  echo.
  echo Docker is not running. Open Docker Desktop and wait until it says "Engine running".
  echo Then run this file again. If Docker Desktop is not installed, see README.md.
  pause
  exit /b 1
)
if not exist .env copy /y .env.example .env >nul
set "PORT=8470"
for /f "tokens=2 delims==" %%p in ('findstr /b "LADDER_PORT=" .env') do set "PORT=%%p"
rem Build only when an image is missing, so normal starts work offline. scripts\repair.bat forces a rebuild.
set "BUILD="
docker image inspect shellladder-app:dev >nul 2>&1 || set "BUILD=--build"
docker image inspect shellladder-lab:dev >nul 2>&1 || set "BUILD=--build"
if defined BUILD echo First run: building images. This needs internet and takes a few minutes.
docker compose up -d %BUILD%
if errorlevel 1 (
  echo.
  echo Build or start failed. Read the red lines above, then see docs\TROUBLESHOOTING.md
  pause
  exit /b 1
)
echo Waiting for the app to answer on http://localhost:%PORT%/ ...
set /a tries=0
:wait
curl.exe -fsS -m 2 "http://127.0.0.1:%PORT%/healthz" >nul 2>&1 && goto ready
set /a tries+=1
if %tries% geq 60 goto timeout
timeout /t 2 /nobreak >nul
goto wait
:timeout
echo.
echo The app did not answer in 2 minutes. Run scripts\status.bat and see docs\TROUBLESHOOTING.md
pause
exit /b 1
:ready
echo Ready: http://localhost:%PORT%/
start "" "http://localhost:%PORT%/"
exit /b 0

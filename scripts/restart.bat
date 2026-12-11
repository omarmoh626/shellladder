@echo off
rem Restarts both containers. Open terminals end (a new shell starts). Progress is kept.
cd /d "%~dp0\.."
docker compose restart
echo Restarted. Reload the browser page.
pause

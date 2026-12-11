@echo off
rem Stops the containers. Your progress and /work files are kept.
cd /d "%~dp0\.."
docker compose stop
echo Stopped. Run scripts\start.bat to continue where you left off.
pause

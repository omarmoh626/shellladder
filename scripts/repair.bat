@echo off
rem Rebuilds images and recreates containers. Progress and /work files are kept (they live in Docker volumes).
rem Files you created inside level home directories are recreated from their starting state.
cd /d "%~dp0\.."
docker compose up -d --build --force-recreate
if errorlevel 1 ( echo Repair failed. See docs\TROUBLESHOOTING.md & pause & exit /b 1 )
echo Repaired. Reload the browser page.
pause

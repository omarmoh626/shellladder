@echo off
cd /d "%~dp0\.."
echo --- containers
docker compose ps
echo.
echo --- last app log lines
docker compose logs --tail 15 app
echo.
echo --- last lab log lines
docker compose logs --tail 15 lab
pause

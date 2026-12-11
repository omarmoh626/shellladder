@echo off
rem DANGER: deletes containers AND volumes: all progress, the master secret, backups and /work files.
cd /d "%~dp0\.."
echo This deletes ALL ShellLadder data: progress, credentials, backups and your /work files.
echo It cannot be undone. To keep progress, close this window instead.
set /p ANS=Type DELETE EVERYTHING to continue: 
if not "%ANS%"=="DELETE EVERYTHING" ( echo Cancelled. & pause & exit /b 1 )
docker compose down -v
echo Done.
pause

@echo off
rem ShellLadder backup (Windows). Copies your progress and your /work files into ONE .tar.gz file in this folder.
rem   scripts\backup.bat [FILE.tar.gz]
rem The game is stopped for a few seconds so the database is not copied half-written, then started again.
rem The file holds the master secret every game password is derived from: keep it private.
setlocal
cd /d "%~dp0\.."
set "PROJECT=%COMPOSE_PROJECT_NAME%"
if "%PROJECT%"=="" set "PROJECT=shellladder"
set "IMAGE=%SHELLLADDER_IMAGE%"
if "%IMAGE%"=="" set "IMAGE=shellladder-app:dev"
set "OUT=%~1"
if "%OUT%"=="" (
  for /f %%i in ('powershell -NoProfile -Command "Get-Date -Format yyyyMMdd-HHmmss"') do set "STAMP=%%i"
  set "OUT=shellladder-backup-%STAMP%.tar.gz"
)
if exist "%OUT%" (
  echo Refusing to overwrite %OUT%. Pick another name.
  exit /b 1
)
docker volume inspect %PROJECT%_data >nul 2>&1
if errorlevel 1 (
  echo There is no volume %PROJECT%_data: nothing to back up yet. Start the game once first.
  exit /b 1
)
docker image inspect %IMAGE% >nul 2>&1
if errorlevel 1 (
  echo Image %IMAGE% not found. Start the game once, then try again.
  exit /b 1
)
echo Stopping the game for the copy...
docker compose stop app lab >nul
for /f %%c in ('docker create --user 0 --network none -e WITH_BACKUPS=0 -v %PROJECT%_data:/data:ro -v %PROJECT%_work:/work:ro --entrypoint sh %IMAGE% /tmp/inside.sh') do set "CID=%%c"
docker cp scripts\inside\backup-inside.sh %CID%:/tmp/inside.sh >nul
docker start -a %CID% >nul
if errorlevel 1 goto failed
docker cp %CID%:/tmp/b.tar.gz "%OUT%" >nul
if errorlevel 1 goto failed
docker rm -f %CID% >nul
echo Starting the game again...
docker compose start app lab >nul
echo Backup written: %OUT%
echo Keep this file private: it holds the master secret of your local game.
if /i not "%~2"=="nopause" pause
exit /b 0
:failed
echo The backup did not complete. Your progress was not changed.
docker rm -f %CID% >nul 2>&1
docker compose start app lab >nul
if /i not "%~2"=="nopause" pause
exit /b 1

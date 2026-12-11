@echo off
rem ShellLadder restore (Windows). Replaces your CURRENT progress and /work files with those in a backup made by scripts\backup.bat.
rem   scripts\restore.bat FILE.tar.gz
rem A safety backup of the current state is made first, next to the file you give. Restore only files you made yourself.
setlocal
cd /d "%~dp0\.."
set "PROJECT=%COMPOSE_PROJECT_NAME%"
if "%PROJECT%"=="" set "PROJECT=shellladder"
set "IMAGE=%SHELLLADDER_IMAGE%"
if "%IMAGE%"=="" set "IMAGE=shellladder-app:dev"
set "FILE=%~1"
if "%FILE%"=="" (
  echo Usage: scripts\restore.bat FILE.tar.gz
  exit /b 2
)
if not exist "%FILE%" (
  echo File not found: %FILE%
  exit /b 2
)
tar -tzf "%FILE%" > "%TEMP%\shellladder-names.txt" 2>nul
if errorlevel 1 (
  echo Not a readable .tar.gz file. Nothing was changed.
  exit /b 1
)
findstr /x /c:"MANIFEST.txt" "%TEMP%\shellladder-names.txt" >nul || goto notours
findstr /x /c:"data/ladder.db" "%TEMP%\shellladder-names.txt" >nul || goto notours
findstr /x /c:"data/master.key" "%TEMP%\shellladder-names.txt" >nul || goto notours
findstr /v /r /c:"^MANIFEST.txt$" /c:"^data/" /c:"^data$" /c:"^work/" /c:"^work$" "%TEMP%\shellladder-names.txt" >nul && goto notours
findstr /r /c:"^\.\./" /c:"/\.\./" /c:"/\.\.$" /c:"^\.\.$" /c:"^/" "%TEMP%\shellladder-names.txt" >nul && goto notours
echo This REPLACES your current progress and your /work files with the ones in %FILE%.
echo A safety backup of the current state is made first.
set /p ANSWER=Type RESTORE to continue: 
if not "%ANSWER%"=="RESTORE" (
  echo Cancelled. Nothing was changed.
  exit /b 1
)
for /f %%i in ('powershell -NoProfile -Command "Get-Date -Format yyyyMMdd-HHmmss"') do set "STAMP=%%i"
for %%d in ("%FILE%") do set "DIR=%%~dpd"
set "SAFETY=%DIR%shellladder-before-restore-%STAMP%.tar.gz"
call scripts\backup.bat "%SAFETY%" nopause
if errorlevel 1 (
  echo The safety backup failed, so nothing was restored.
  exit /b 1
)
docker compose stop app lab >nul
for /f %%c in ('docker create --user 0 --network none -v %PROJECT%_data:/data -v %PROJECT%_work:/work --entrypoint sh %IMAGE% /tmp/inside.sh') do set "CID=%%c"
docker cp scripts\inside\restore-inside.sh %CID%:/tmp/inside.sh >nul
docker cp "%FILE%" %CID%:/tmp/restore.tar.gz >nul
docker start -a %CID% >nul
set "RC=%ERRORLEVEL%"
docker rm -f %CID% >nul 2>&1
docker compose up -d >nul
if not "%RC%"=="0" (
  echo The restore did not complete. A safety copy of your earlier state is %SAFETY%
  pause
  exit /b 1
)
echo Restored from %FILE%.
echo Safety copy of what was there before: %SAFETY%
echo The lab recreates any level whose data differs from the restored progress within a few seconds; open terminals end.
pause
exit /b 0
:notours
echo This does not look like a ShellLadder backup (or it holds unsafe names). Nothing was changed.
exit /b 1

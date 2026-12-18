@echo off
title Maistro Fix & Build
cd /d "%~dp0"
echo Getting latest files...
if exist .git (
  git pull
) else (
  echo This is not a git folder. Please re-clone:
  echo cd X:\
  echo git clone https://github.com/spellstackstudios/maistro-live.git Maistro
  pause
  exit /b 1
)
echo.
echo Building Maistro.exe with auto-updater...
call npm install -g pkg
call npm install
call npm run build
echo.
echo Done. You now have Maistro.exe
echo Double-click it from now on.
pause

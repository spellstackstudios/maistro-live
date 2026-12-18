@echo off
title Maistro Update
cd /d "%~dp0"
if not exist .git (
  echo This folder is not a git clone. Delete it and re-clone:
  echo git clone https://github.com/spellstackstudios/maistro-live.git
  pause
  exit /b 1
)
echo Pulling latest Maistro...
git pull
echo.
echo Done. You can now run START-MAISTRO.bat
pause

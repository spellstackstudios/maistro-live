@echo off
title Maistro
color 0A
echo ========================================
echo          MAISTRO (Auto-Update)
echo ========================================
echo.

cd /d "%~dp0"

:: Check Node
where node >nul 2>&1
if errorlevel 1 (
  echo Node.js is required.
  echo Download LTS from https://nodejs.org and install, then run this again.
  pause
  exit /b 1
)

:: Auto-update if this is a git repo
if exist .git (
  echo Checking for updates...
  git pull --quiet
  if errorlevel 1 (
    echo Update check failed (offline or no internet). Continuing with current version...
  ) else (
    echo Up to date.
  )
  echo.
)

:: Setup bridge if needed
if not exist maistro-bridge (
  echo First-time setup...
  node maistro-setup.mjs --out maistro-bridge
)

if exist index.html (
  if not exist maistro-bridge\maistro.html (
    copy /Y index.html maistro-bridge\maistro.html >nul
  )
)

echo Starting Maistro...
echo Opening browser. Leave this window open.
start "" "http://127.0.0.1:8787"
echo.
node maistro-bridge\maistro-bridge.mjs
echo.
echo Stopped.
pause

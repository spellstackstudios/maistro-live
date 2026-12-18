@echo off
title Maistro
color 0A
echo ========================================
echo          MAISTRO PORTABLE
echo ========================================
echo.
echo Leave this window open while using Maistro.
echo Close it to stop.
echo.

cd /d "%~dp0"

where node >nul 2>&1
if errorlevel 1 (
  echo ERROR: Node.js not found.
  echo.
  echo 1. Go to https://nodejs.org
  echo 2. Download and install the LTS version
  echo 3. Restart this window and run again
  echo.
  pause
  exit /b 1
)

if not exist maistro-bridge (
  echo Setting up bridge (first time only)...
  node maistro-setup.mjs --out maistro-bridge
  if errorlevel 1 (
    echo Setup failed.
    pause
    exit /b 1
  )
)

if exist index.html (
  if not exist maistro-bridge\maistro.html (
    copy /Y index.html maistro-bridge\maistro.html >nul
  )
)

echo Starting bridge...
echo Opening browser to http://127.0.0.1:8787
start "" "http://127.0.0.1:8787"
echo.
node maistro-bridge\maistro-bridge.mjs
echo.
echo Bridge stopped.
pause

@echo off
title Maistro
echo Starting Maistro...
echo.
echo Leave this window open while you use Maistro.
echo Closing it stops the local bridge.
echo.
cd /d "%~dp0"
if not exist node_modules (
  echo First time: checking Node...
)
where node >nul 2>&1
if errorlevel 1 (
  echo ERROR: Node.js is not installed.
  echo Download and install it from https://nodejs.org then run this again.
  pause
  exit /b 1
)
if not exist maistro-bridge (
  echo Running setup...
  node maistro-setup.mjs --out maistro-bridge
)
if not exist maistro-bridge\maistro.html (
  copy /Y index.html maistro-bridge\maistro.html
)
start "" "http://127.0.0.1:8787"
node maistro-bridge\maistro-bridge.mjs
pause

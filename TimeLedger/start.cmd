@echo off
setlocal
cd /d "%~dp0"

where node >nul 2>nul
if errorlevel 1 (
  echo [x] Node.js not found. Install Node 20+ from https://nodejs.org
  pause
  exit /b 1
)

if not exist "node_modules" (
  echo [1/2] Installing dependencies...
  call npm install --no-audit --no-fund
  if errorlevel 1 (
    echo [x] Install failed.
    pause
    exit /b 1
  )
)

echo [2/2] Starting TimeLedger at http://localhost:3100
start "" http://localhost:3100
call npm run dev
pause

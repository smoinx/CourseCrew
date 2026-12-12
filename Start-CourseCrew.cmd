@echo off
setlocal
cd /d "%~dp0backend" || exit /b 1
where node.exe >nul 2>nul
if errorlevel 1 (
  echo Node.js 22.9 or newer is required. Install Node.js and reopen this launcher.
  pause
  exit /b 1
)
node -e "const [major, minor] = process.versions.node.split('.').map(Number); process.exit(+(major < 22 || (major === 22 && minor < 9)))"
if errorlevel 1 (
  echo Please update to Node.js 22.9 or newer.
  pause
  exit /b 1
)
if not exist "node_modules\mongodb\package.json" goto install
if not exist "node_modules\express\package.json" goto install
goto run

:install
call npm.cmd ci
if errorlevel 1 (
  echo Dependency installation failed.
  pause
  exit /b 1
)

:run
call npm.cmd run dev
if errorlevel 1 pause

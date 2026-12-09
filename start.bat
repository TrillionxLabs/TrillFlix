@echo off
setlocal
if not defined PORT set "PORT=4310"
set "URL=http://localhost:%PORT%"

where node >nul 2>&1
if errorlevel 1 (
  echo.
  echo [!] Node.js 18+ was not found on your PATH.
  echo.
  echo Install Node.js LTS in one line using winget:
  echo   winget install OpenJS.NodeJS.LTS
  echo.
  echo Or download the official LTS installer: https://nodejs.org
  echo After installing, close and reopen this window, verify with "node -v", and double-click start.bat again.
  echo.
  pause
  exit /b 1
)

for /f "delims=" %%v in ('node -p "process.versions.node.split('.')[0]"') do set NODE_MAJOR=%%v
if %NODE_MAJOR% LSS 18 (
  echo.
  echo [!] Node.js 18+ is required. Please upgrade with:
  echo   winget install OpenJS.NodeJS.LTS
  echo.
  pause
  exit /b 1
)

node -e "const n=require('net');const p=Number(process.env.PORT);const s=n.createServer();s.once('error',e=>process.exit(e.code==='EADDRINUSE'?1:2));s.listen(p,'127.0.0.1',()=>s.close(()=>process.exit(0)));"
if errorlevel 1 (
  echo.
  echo [!] Port %PORT% is already in use.
  echo TrillFlix and the AI connector use this same port.
  echo Close the other program, or run:
  echo   set PORT=4311
  echo   start.bat
  echo.
  pause
  exit /b 1
)

echo Starting TrillFlix at %URL% ...
start "" "%URL%"
node "%~dp0server.mjs"

@echo off
setlocal
cd /d "%~dp0"
if not exist "dist\index.html" (
  call npm.cmd ci
  if errorlevel 1 goto failed
  call npm.cmd run build
  if errorlevel 1 goto failed
)
node server.mjs
if errorlevel 1 goto failed
exit /b

:failed
echo Could not launch Kardex Quiz. Check that Node.js is installed and the port is available.
pause
exit /b 1

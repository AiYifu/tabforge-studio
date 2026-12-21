@echo off
cd /d "%~dp0"
if not exist "dist\index.html" (
  echo Building TabForge Studio...
  call npm run build
)
if not exist "dist-electron\main.js" (
  call npm run build:electron
)
start "" "%~dp0node_modules\.bin\electron.cmd" .

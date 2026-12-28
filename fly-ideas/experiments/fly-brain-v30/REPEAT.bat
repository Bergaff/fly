@echo off
setlocal
chcp 65001 >nul
pushd "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
  echo Для расчёта установите Node.js 24. Демо доступно через OPEN-BRAIN.bat без установки.
  pause
  popd
  exit /b 1
)
start "" /b /wait /belownormal node repeat.js
set "result=%errorlevel%"
pause
popd
exit /b %result%

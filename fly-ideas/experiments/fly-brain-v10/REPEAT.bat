@echo off
setlocal
chcp 65001 >nul
pushd "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
  echo Для повторения расчёта установите Node.js 24. Демо открывается без него через OPEN-BRAIN.bat.
  pause
  popd
  exit /b 1
)
start "" /b /wait /belownormal node repeat.js
set "result=%errorlevel%"
pause
popd
exit /b %result%

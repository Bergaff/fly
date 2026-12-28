@echo off
setlocal
pushd "%~dp0"
py -3.12 verify.py
set "rc=%errorlevel%"
pause
popd
exit /b %rc%

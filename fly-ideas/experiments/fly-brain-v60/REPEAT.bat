@echo off
setlocal
pushd "%~dp0"
chcp 65001 >nul
if exist ".venv\Scripts\python.exe" goto ready
where py >nul 2>nul
if errorlevel 1 goto missing
py -3.12 -m venv .venv
if errorlevel 1 goto missing
:ready
".venv\Scripts\python.exe" -m pip install -r requirements.txt
if errorlevel 1 goto failed
start "" /b /wait /belownormal ".venv\Scripts\python.exe" repeat.py
if errorlevel 1 goto failed
goto done
:missing
echo Please install 64-bit Python 3.12 with the py launcher.
:failed
echo Calculation did not complete.
pause
popd
exit /b 1
:done
pause
popd
exit /b 0

@echo off
setlocal
pushd "%~dp0"
if not exist "local\brain\graph.npz" if not exist "local\brain\male.feather" goto missing
if not exist ".venv\Scripts\python.exe" py -3.12 -m venv .venv
if not exist ".venv\Scripts\python.exe" goto failed
".venv\Scripts\python.exe" -m pip install -r "..\male-song\requirements.txt"
if errorlevel 1 goto failed
start "" /b /wait /belownormal ".venv\Scripts\python.exe" repeat.py
if errorlevel 1 goto failed
pause
popd
exit /b 0
:missing
echo Please place the three MaleCNS files in local\brain. See REPRODUCE.md.
:failed
echo Calculation did not complete.
pause
popd
exit /b 1

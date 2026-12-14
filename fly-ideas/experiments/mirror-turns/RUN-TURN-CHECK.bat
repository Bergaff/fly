@echo off
cd /d "%~dp0"
set "PY=..\..\workspace\.venv-flygym\Scripts\python.exe"
if not exist "%PY%" set "PY=python"
set "DATA=..\..\workspace\data"
if defined FLY_DATA set "DATA=%FLY_DATA%"
set "OPENBLAS_NUM_THREADS=1"
"%PY%" test_screen.py || goto failed
"%PY%" screen.py "%DATA%" || goto failed
"%PY%" followup.py "%DATA%" > local-followup.json || goto failed
echo See local-result.json and local-followup.json
pause
exit /b 0
:failed
echo Check Python 3.11 or newer, numpy, scipy, pyarrow and FlyWire files. See README.md.
pause
exit /b 1

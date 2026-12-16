@echo off
cd /d "%~dp0"
set "PY=..\workspace\.venv-flygym\Scripts\python.exe"
if not exist "%PY%" set "PY=python"
"%PY%" templates\wing_memory.py || goto failed
"%PY%" templates\wing_view.py wing-memory.json || goto failed
start "" wing-memory.html
exit /b 0
:failed
echo Python 3 and NumPy required. See error above.
pause
exit /b 1

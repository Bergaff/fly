@echo off
cd /d "%~dp0"
setlocal
set "OPENBLAS_NUM_THREADS=1"
set "PY=local\venv\Scripts\python.exe"
if not exist "%PY%" set "PY=python"
if not exist local mkdir local
set "DATA=local"
if defined MALE_SONG_DATA set "DATA=%MALE_SONG_DATA%"
if exist local\main\STOP goto stopped
if exist local\more\STOP goto stopped
"%PY%" test_model.py || goto failed
if not exist local\brain\graph.json (
  "%PY%" prepare.py "%DATA%" local\brain || goto failed
)
"%PY%" sweep.py local\brain local\main || goto failed
if exist local\main\STOP goto stopped
"%PY%" analyze.py local\brain local\main local\report || goto failed
"%PY%" replicate.py local\brain local\more local\extension || goto failed
if exist local\more\STOP goto stopped
echo Results in local\report and local\extension
pause
exit /b 0
:stopped
echo Paused. Rename STOP in local\main or local\more before resuming.
pause
exit /b 0
:failed
echo Check README.md, Python and the three MaleCNS files.
pause
exit /b 1

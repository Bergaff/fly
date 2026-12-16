@echo off
cd /d "%~dp0"
if not exist "local\full" mkdir "local\full"
echo pause>"local\full\STOP"
echo Pause requested. Run RUN-LARGE.bat again after the worker stops.
pause

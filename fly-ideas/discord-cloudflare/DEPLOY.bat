@echo off
cd /d "%~dp0"
call npm run deploy
if errorlevel 1 echo Deployment failed. See README.md.
pause

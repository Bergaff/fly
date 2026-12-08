@echo off
cd /d "%~dp0"
call npx wrangler login
if errorlevel 1 echo Login failed. See README.md.
pause

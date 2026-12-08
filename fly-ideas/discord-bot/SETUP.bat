@echo off
cd /d "%~dp0"
where node >nul 2>nul || (echo Install Node.js 22 LTS first. & pause & exit /b 1)
where npm >nul 2>nul || (echo npm not found. & pause & exit /b 1)
call npm ci
if errorlevel 1 (echo Installation failed. & pause & exit /b 1)
if not exist .env copy .env.example .env >nul
echo Done. Open .env in Notepad and fill token and application ID. See README.md.
notepad .env
pause

@echo off
cd /d "%~dp0"
where node >nul 2>nul || (echo Install Node.js 22.12 or newer first. & pause & exit /b 1)
call npm ci
if errorlevel 1 (echo Installation failed. & pause & exit /b 1)
if not exist .env copy .env.example .env >nul
echo Fill in the Discord bot token and application ID. Never share your token.
notepad .env
pause

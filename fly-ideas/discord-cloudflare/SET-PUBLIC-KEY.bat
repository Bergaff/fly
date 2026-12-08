@echo off
cd /d "%~dp0"
echo Paste Discord PUBLIC KEY, not the bot token.
call npx wrangler secret put DISCORD_PUBLIC_KEY
if errorlevel 1 echo Failed. See README.md.
pause

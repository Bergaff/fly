@echo off
chcp 65001 >nul
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
  echo Установите Node.js 22 LTS: https://nodejs.org
  pause
  exit /b 1
)
if not exist node_modules (
  echo Первый запуск: установка зависимостей приложения через интернет...
  call npm ci
  if errorlevel 1 (
    echo Не удалось установить зависимости.
    pause
    exit /b 1
  )
)
set VITE_PUBLIC_SHOWCASE=1
echo Открываю лабораторию в браузере. Закройте это окно для остановки.
call npm run dev -- --host 127.0.0.1 --open /#laboratory
pause

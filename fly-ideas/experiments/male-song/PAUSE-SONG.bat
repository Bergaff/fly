@echo off
cd /d "%~dp0"
if not exist local\main mkdir local\main
if not exist local\more mkdir local\more
type nul >local\main\STOP
type nul >local\more\STOP
echo Pause requested at the next block boundary.
pause

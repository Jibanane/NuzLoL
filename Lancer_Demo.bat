@echo off
chcp 65001 >nul
cd /d "%~dp0"
where node >nul 2>nul || (echo Node.js n'est pas installe. Telecharge-le sur https://nodejs.org puis relance ce fichier. & pause & exit /b 1)
node src\app\main.js --demo
pause

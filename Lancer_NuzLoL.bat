@echo off
chcp 65001 >nul
cd /d "%~dp0"
where node >nul 2>nul || (echo Node.js n'est pas installe. Telecharge-le sur https://nodejs.org puis relance ce fichier. & pause & exit /b 1)
echo Lancement de NuzLoL... (laisse cette fenetre ouverte)
set NUZLOL_LAUNCHER=1
:start
node src\app\main.js
if %errorlevel%==42 (echo Mise a jour installee, redemarrage... & goto start)
pause

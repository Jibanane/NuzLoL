@echo off
chcp 65001 >nul
cd /d "%~dp0"
where node >nul 2>nul || (echo Node.js n'est pas installe. Telecharge-le sur https://nodejs.org puis relance ce fichier. & pause & exit /b 1)
echo Lancement de NuzLoL... (laisse cette fenetre ouverte)
node src\app\main.js
pause

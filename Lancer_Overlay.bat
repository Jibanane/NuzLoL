@echo off
chcp 65001 >nul
title Overlay NuzLoL
cd /d "%~dp0overlay"
where npm >nul 2>nul || (echo Node.js est requis : https://nodejs.org & pause & exit /b 1)
if not exist node_modules\electron (
  echo Premiere installation de l overlay, ca prend une minute...
  call npm install --no-audit --no-fund || (pause & exit /b 1)
)
echo Overlay lance. Ctrl+Maj+O pour le masquer. LoL doit etre en Fenetre sans bordure.
call npx electron .

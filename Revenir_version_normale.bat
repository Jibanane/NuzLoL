@echo off
chcp 65001 >nul
cd /d "%~dp0"
if not exist "src\app\updater.js" (echo Mets ce fichier dans le dossier de NuzLoL, a cote de Lancer_NuzLoL.bat, puis relance-le. & pause & exit /b 1)
where node >nul 2>nul || (echo Node.js n'est pas installe. & pause & exit /b 1)
node -e "const fs=require('fs'),f='data/update.json';fs.mkdirSync('data',{recursive:true});let c={};if(fs.existsSync(f))c=JSON.parse(fs.readFileSync(f,'utf8'));const d='data/sauvegarde-'+Date.now();fs.mkdirSync(d);for(const x of fs.readdirSync('data'))if(x.endsWith('.json'))fs.copyFileSync('data/'+x,d+'/'+x);delete c.branch;delete c.enabled;fs.rmSync('VERSION',{force:true});fs.writeFileSync(f,JSON.stringify(c,null,2))"
if errorlevel 1 (echo Le changement n'a pas marche, rien n'est modifie. & pause & exit /b 1)
echo Retour a la version normale.
echo Ferme NuzLoL s'il est ouvert, puis relance Lancer_NuzLoL.bat.
pause

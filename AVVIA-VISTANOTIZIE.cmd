@echo off
cd /d "%~dp0"
echo VistaNotizie 2.2 - anteprima locale
echo Dopo l'avvio apri http://localhost:3000
echo Redazione: http://localhost:3000/studio
call npm run dev
pause

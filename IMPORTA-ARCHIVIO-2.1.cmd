@echo off
cd /d "%~dp0"
echo Copia i contenuti da VistaNotizie 2.1 senza modificare il vecchio progetto.
call npm run migrate
pause

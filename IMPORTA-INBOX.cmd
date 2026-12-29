@echo off
cd /d "%~dp0"
echo Importa come bozze i file JSON nella cartella inbox.
call npm run ingest
pause

@echo off
REM Ajandekgep forditasa ezen a gepen (altalaban nem kell: a GitHub elkesziti)
cd /d "%~dp0"
py -3 -m venv .venv || goto :err
.venv\Scripts\python -m pip install -r requirements.txt -r requirements-build.txt || goto :err
.venv\Scripts\python -m PyInstaller --noconfirm Ajandekgep.spec || goto :err
copy /y installer\Telepites.bat dist\Ajandekgep\ >nul
call dist\Ajandekgep\Telepites.bat
goto :eof
:err
echo *** HIBA ***
pause

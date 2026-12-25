@echo off
REM Ajandekgep telepitese: a program mappajat bemasolja a felhasznaloi Programs
REM mappaba, es parancsikont tesz a Start menube es az Asztalra.
REM Frissiteskor is ezt kell futtatni (a beallitasok megmaradnak).
cd /d "%~dp0"
set "SRC=%~dp0"
set "DEST=%LOCALAPPDATA%\Programs\Ajandekgep"

if not exist "%SRC%Ajandekgep.exe" goto :nofile

echo Ajandekgep telepitese ide: %DEST%
taskkill /im Ajandekgep.exe /f >nul 2>nul
timeout /t 3 /nobreak >nul
robocopy "%SRC%." "%DEST%" /MIR /XF Telepites.bat OLVASSEL.txt /NFL /NDL /NJH /NJS /NP >nul
if errorlevel 8 goto :err

powershell -NoProfile -ExecutionPolicy Bypass -Command "$t=Join-Path $env:LOCALAPPDATA 'Programs\Ajandekgep\Ajandekgep.exe'; $w=New-Object -ComObject WScript.Shell; $nev='Aj'+[char]0xE1+'nd'+[char]0xE9+'kg'+[char]0xE9+'p.lnk'; foreach($d in @([Environment]::GetFolderPath('Programs'),[Environment]::GetFolderPath('Desktop'))){ $l=$w.CreateShortcut((Join-Path $d $nev)); $l.TargetPath=$t; $l.WorkingDirectory=(Split-Path $t); $l.IconLocation=$t; $l.Description='Nevre szolo 3D ajandekok es termekkepek'; $l.Save() }"
if errorlevel 1 goto :err

echo.
echo ==========================================================
echo  KESZ! Inditas: Start menu vagy Asztal - Ajandekgep
echo  (A kicsomagolt mappa most mar torolheto.)
echo ==========================================================
start "" "%DEST%\Ajandekgep.exe"
goto :end

:nofile
echo HIBA: a Telepites.bat-ot a kicsomagolt Ajandekgep mappabol inditsd
echo (ugyanott, ahol a Ajandekgep.exe van), ne a zip-en belulrol.
echo Jobb klikk a zip-en: "Osszes kibontasa...", utana abban a mappaban.
goto :end
:err
echo *** HIBA tortent a telepites kozben. ***
:end
echo.
pause

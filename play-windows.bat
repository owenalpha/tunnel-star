@echo off
title Tunnel Star
cd /d "%~dp0"
if not exist "server\serve.ps1" goto unzip
if not exist "tunnel-game\index.html" goto unzip
powershell -NoProfile -ExecutionPolicy Bypass -File "server\serve.ps1" %*
if errorlevel 1 pause
exit /b

:unzip
echo.
echo   The rest of the game is not next to this file.
echo   If you opened a ZIP file: right-click the ZIP, choose "Extract All",
echo   then open play-windows in the new folder.
echo.
pause
exit /b 1

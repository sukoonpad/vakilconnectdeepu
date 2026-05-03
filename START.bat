@echo off
setlocal EnableDelayedExpansion
title VakilConnect - Starting Local Server
color 0B

echo.
echo   ============================================================
echo        VakilConnect - India's #1 Legal Marketplace
echo        Zero-Dependency Launcher (no npm install needed)
echo   ============================================================
echo.

REM ---- Locate Node.js ----
set "NODE_EXE="

where node >nul 2>nul
if %ERRORLEVEL% EQU 0 (
    set "NODE_EXE=node"
    goto NODE_FOUND
)

if exist "%ProgramFiles%\nodejs\node.exe" (
    set "NODE_EXE=%ProgramFiles%\nodejs\node.exe"
    set "PATH=%ProgramFiles%\nodejs;%PATH%"
    goto NODE_FOUND
)
if exist "%ProgramFiles(x86)%\nodejs\node.exe" (
    set "NODE_EXE=%ProgramFiles(x86)%\nodejs\node.exe"
    set "PATH=%ProgramFiles(x86)%\nodejs;%PATH%"
    goto NODE_FOUND
)
if exist "%LOCALAPPDATA%\Programs\nodejs\node.exe" (
    set "NODE_EXE=%LOCALAPPDATA%\Programs\nodejs\node.exe"
    set "PATH=%LOCALAPPDATA%\Programs\nodejs;%PATH%"
    goto NODE_FOUND
)

color 0C
echo   [ERROR] Node.js nahi mil raha!
echo.
echo   Install steps:
echo     1. https://nodejs.org/ khul raha hai...
echo     2. LTS version download karo
echo     3. Install karo (Next - Next - Finish)
echo     4. Computer RESTART karo
echo     5. Phir START.bat chalao
echo.
pause
start https://nodejs.org/
pause
exit /b 1

:NODE_FOUND
echo   [OK] Node.js: !NODE_EXE!
"!NODE_EXE!" --version
echo.

REM ---- Change to local-dev folder ----
cd /d "%~dp0local-dev"
if not exist "server-nodeps.js" (
    color 0C
    echo   [ERROR] server-nodeps.js missing!
    echo   Current dir: %CD%
    pause
    exit /b 1
)

echo   [OK] Server file found: server-nodeps.js
echo   [INFO] Zero dependencies - using only Node.js built-ins
echo.

echo   [STEP 1/2] Browser 3 second mein auto-open hoga...
echo   [STEP 2/2] Server start ho raha hai...
echo.
echo   ============================================================
echo     ** IS WINDOW KO BAND MAT KARNA **
echo     Server tab hi chalega jab tak window khuli hai.
echo     Stop: Ctrl+C dabao
echo   ============================================================
echo.

REM ---- Open browser after delay ----
start "" /B cmd /c "timeout /t 3 /nobreak >nul && start http://localhost:4000/app"

REM ---- Launch server (with experimental SQLite flag for Node 22/23; not needed for Node 24+) ----
"!NODE_EXE!" --experimental-sqlite server-nodeps.js
if %ERRORLEVEL% NEQ 0 (
    echo.
    echo   Server exit with error code %ERRORLEVEL%
    echo   Agar "node:sqlite not available" error aaye to aapka Node.js version 22.5 se kam hai.
    echo   Update karo: https://nodejs.org/
)

echo.
echo   ============================================================
echo     Server stopped ya crash.
echo     Error upar dikha ho to screenshot bhejo.
echo   ============================================================
pause

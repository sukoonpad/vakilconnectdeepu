@echo off
setlocal EnableDelayedExpansion
title VakilConnect - Push to GitHub
color 0A

echo.
echo   ============================================================
echo        VakilConnect - Push to GitHub Helper
echo   ============================================================
echo.

REM ---- Check git ----
where git >nul 2>nul
if %ERRORLEVEL% NEQ 0 (
    color 0C
    echo   [ERROR] Git installed nahi hai!
    echo.
    echo   Install karo:
    echo     1. https://git-scm.com/download/win khul raha hai
    echo     2. Download karo, install karo ^(saari default options accept karo^)
    echo     3. Computer restart karo
    echo     4. Phir is batch file ko dobara chalao
    echo.
    pause
    start https://git-scm.com/download/win
    exit /b 1
)

echo   [OK] Git installed:
git --version
echo.

cd /d "%~dp0"

REM ---- Clean broken .git if exists ----
if exist ".git\config.lock" (
    echo   [CLEAN] Purani broken .git folder delete kar raha hu...
    rmdir /s /q .git 2>nul
    if exist ".git" (
        echo   [ERROR] .git folder delete nahi ho raha. Manually delete karo aur dobara try karo.
        pause
        exit /b 1
    )
)

REM ---- Initialize fresh git repo ----
if not exist ".git" (
    echo   [STEP 1/4] Git repo initialize...
    git init -b main
    git config user.email "sukoonpad@gmail.com"
    git config user.name "Deepu"
) else (
    echo   [STEP 1/4] Git repo already initialized
)
echo.

REM ---- Stage files ----
echo   [STEP 2/4] Files add...
git add .
git status --short | more
echo.

REM ---- Commit ----
echo   [STEP 3/4] Pehla commit...
git commit -m "Initial commit: VakilConnect legal marketplace" 2>&1
echo.

REM ---- Remote setup ----
echo   ============================================================
echo     [STEP 4/4] GitHub Remote Setup
echo   ============================================================
echo.

git remote get-url origin >nul 2>nul
if %ERRORLEVEL% EQU 0 (
    echo   Remote already set:
    git remote -v
    echo.
    set /p DOPUSH="Push to existing remote now? (y/n): "
    if /i "!DOPUSH!"=="y" goto DO_PUSH
    goto MANUAL
)

echo.
echo   ============================================================
echo     AB YE KARO:
echo   ============================================================
echo.
echo   1. Browser me kholo: https://github.com/new
echo   2. Repository name: vakilconnect
echo   3. PUBLIC choose karo
echo   4. "Initialize with README" ko UNCHECK rakho ^(already hai^)
echo   5. "Create repository" click karo
echo   6. Next page pe jo URL dikhega ^(jaisa ki https://github.com/USERNAME/vakilconnect.git^) wo copy karo
echo.
set /p REPO_URL="GitHub repo URL paste karo (jaisa ki https://github.com/USERNAME/vakilconnect.git): "

if "!REPO_URL!"=="" (
    echo   [ERROR] URL nahi diya. Exit.
    pause
    exit /b 1
)

echo.
echo   [INFO] Remote add kar raha hu: !REPO_URL!
git remote add origin "!REPO_URL!"

:DO_PUSH
echo.
echo   [INFO] GitHub pe push kar raha hu...
echo   [INFO] Browser me GitHub login window khul sakta hai - login kar do.
echo.
git push -u origin main
if %ERRORLEVEL% NEQ 0 (
    color 0C
    echo.
    echo   [ERROR] Push fail hua. Common reasons:
    echo     - Git credentials set nahi - GitHub Desktop install karo ya
    echo       "git config --global credential.helper manager" run karo
    echo     - Repo URL galat hai
    echo     - Internet issue
    echo.
    pause
    exit /b 1
)

color 0A
echo.
echo   ============================================================
echo     [SUCCESS] Push ho gaya!
echo   ============================================================
echo.
git remote -v
echo.
echo   Ab browser me apna GitHub repo dekho.
echo.
echo   NEXT STEP ^(live karne ke liye^):
echo     1. https://render.com pe sign up with GitHub
echo     2. "New +" -^> "Blueprint" -^> is repo ko select karo
echo     3. Render render.yaml dekh ke auto deploy karega
echo     4. 2-3 min me live URL milega like: https://vakilconnect.onrender.com
echo.
pause
exit /b 0

:MANUAL
echo.
echo   Manual commands agar baad me karna ho:
echo     git push -u origin main
echo.
pause

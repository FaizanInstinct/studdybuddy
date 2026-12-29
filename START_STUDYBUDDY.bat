@echo off
setlocal

REM StudyBuddy one-click Windows launcher.
REM It keeps the SQLite database inside this project folder's instance directory.
cd /d "%~dp0"

echo.
echo ==========================================
echo        StudyBuddy Local Setup and Run
echo ==========================================
echo.

if not exist ".venv\Scripts\python.exe" (
    echo Creating the project virtual environment...
    where py >nul 2>&1
    if %errorlevel% equ 0 (
        py -3 -m venv .venv
    ) else (
        python -m venv .venv
    )
    if errorlevel 1 (
        echo Could not create the Python virtual environment.
        echo Install Python 3.10 or newer from https://www.python.org/downloads/windows/
        pause
        exit /b 1
    )
)

echo Installing or checking backend dependencies...
".venv\Scripts\python.exe" -m pip install --upgrade pip
".venv\Scripts\python.exe" -m pip install -r backend\requirements.txt
if errorlevel 1 (
    echo Backend dependency installation failed.
    pause
    exit /b 1
)

if not exist "frontend\node_modules" (
    echo Installing frontend dependencies...
    pushd frontend
    call npm install
    if errorlevel 1 (
        popd
        echo Frontend dependency installation failed.
        pause
        exit /b 1
    )
    popd
)

echo Building the React frontend...
pushd frontend
call npm run build
if errorlevel 1 (
    popd
    echo Frontend build failed.
    pause
    exit /b 1
)
popd

if not exist "instance" mkdir instance

REM Flask reads Gmail settings directly from the environment or Windows user settings.

echo.
echo StudyBuddy is starting at http://127.0.0.1:5000
echo Close this window to stop the application.
echo.
".venv\Scripts\python.exe" run.py

pause

@echo off
rem Builds the app, puts it together with the save engine and starts it in your browser.
rem For development and testing. Players get the installer instead.
setlocal
cd /d "%~dp0"

where python >nul 2>nul || (echo Python 3.10 or newer is needed: https://www.python.org/downloads/ & pause & exit /b 1)
where npm >nul 2>nul || (echo Node.js is needed: https://nodejs.org/ & pause & exit /b 1)

if not exist vendor\save-garage\engine\main.py (
  git clone --depth 1 https://github.com/NotHGM/save-garage.git vendor\save-garage || (pause & exit /b 1)
)
if not exist vendor\save-garage\.venv\Scripts\python.exe (
  python -m venv vendor\save-garage\.venv || (pause & exit /b 1)
  vendor\save-garage\.venv\Scripts\python -m pip install -r vendor\save-garage\requirements.txt || (pause & exit /b 1)
)
if not exist node_modules call npm install || (pause & exit /b 1)
if not exist public\art\pictures.js powershell -NoProfile -ExecutionPolicy Bypass -File scripts\sync-art.ps1 || (pause & exit /b 1)

call npm run build || (pause & exit /b 1)
powershell -NoProfile -ExecutionPolicy Bypass -File scripts\stage-runtime.ps1 || (pause & exit /b 1)

echo.
echo Starting the save engine. Keep this window open while you use the app.
vendor\save-garage\.venv\Scripts\python runtime\launch_engine.py runtime\engine\main.py --open
pause

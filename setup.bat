@echo off
rem Run once, with internet. Needs Python 3.12 or newer from python.org.
cd /d "%~dp0"
py -3 -m venv .venv || (echo Python was not found. Install it from python.org and run setup.bat again. & pause & exit /b 1)
.venv\Scripts\python -m pip install --upgrade pip
.venv\Scripts\python -m pip install -r requirements.txt || (echo Installation failed. Check the internet connection. & pause & exit /b 1)
echo Ready. Start the dashboard with run_demo.bat, it works offline.
pause

@echo off
rem Starts the dashboard in the browser. No internet needed.
cd /d "%~dp0"
if not exist .venv\Scripts\python.exe (echo Run setup.bat first. & pause & exit /b 1)
.venv\Scripts\python -m streamlit run app\app.py
pause

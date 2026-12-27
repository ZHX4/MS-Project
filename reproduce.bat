@echo off
rem reproduce.bat        runs every experiment, then draws every figure and table (about 15 to 20 minutes)
rem reproduce.bat test   runs the automatic tests
cd /d "%~dp0"
if not exist .venv\Scripts\python.exe (echo Run setup.bat first. & pause & exit /b 1)
if "%1"=="test" (.venv\Scripts\python -m pytest -q & pause & exit /b)
.venv\Scripts\python scripts\check_data.py || exit /b 1
.venv\Scripts\python scripts\reconstruct_si.py || exit /b 1
.venv\Scripts\python scripts\run_all.py || exit /b 1
.venv\Scripts\python scripts\make_figures.py || exit /b 1
.venv\Scripts\python scripts\make_tables.py || exit /b 1
echo Done. See results\ and report\figures\.
pause

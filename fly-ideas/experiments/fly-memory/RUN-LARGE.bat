@echo off
setlocal
cd /d "%~dp0"
echo Large experiment. 12 CPU runs, about 4 GB of checkpoints.
echo Needs Node.js and Python 3.12. First use downloads PyTorch CPU and Tiny Shakespeare.
echo Use PAUSE-LARGE.bat to request a pause. Do not start a second copy.
choice /C YN /M "Start or resume training"
if errorlevel 2 exit /b
where node >nul 2>nul || goto :missing
where py >nul 2>nul || goto :missing
if not exist local mkdir local
if not exist local\venv\Scripts\python.exe (
  py -3.12 -m venv local\venv || goto :missing
)
set "PY=local\venv\Scripts\python.exe"
"%PY%" -c "import torch, numpy; assert torch.__version__.split('+')[0]=='2.8.0'" >nul 2>nul
if errorlevel 1 (
  "%PY%" -m pip install numpy==2.3.5 || goto :failed
  "%PY%" -m pip install torch==2.8.0 --index-url https://download.pytorch.org/whl/cpu || goto :failed
)
if not exist local\input.txt (
  curl.exe -fL https://raw.githubusercontent.com/karpathy/char-rnn/master/data/tinyshakespeare/input.txt -o local\input.part || goto :failed
  move local\input.part local\input.txt >nul || goto :failed
)
if exist local\full\STOP (
  move /Y local\full\STOP local\full\STOP.last >nul || goto :failed
)
start "" /wait /belownormal "%PY%" large.py local\input.txt local\full --full
if errorlevel 1 goto :failed
if exist local\full\large.json echo Finished. Results in local\full\large.json
pause
exit /b
:missing
echo Please install Node.js and Python 3.12 with the Python launcher.
:failed
echo Could not finish. Check the message above. Existing checkpoints are kept.
pause
exit /b 1

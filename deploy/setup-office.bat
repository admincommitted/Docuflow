@echo off
REM Docuflow on the office PC - run ONCE after cloning (double-click, or from cmd).
REM Installs packages, builds the frontend, starts Docuflow under PM2 (one process: the API also serves the app),
REM and makes PM2 start it again every time this Windows user logs in.
setlocal
cd /d "%~dp0.."

where node >nul 2>nul || (echo Node.js is not installed. Install Node 24 LTS first. & goto :fail)

if not exist "backend\.env" (
  echo backend\.env is missing. Copy your .env here, with the OFFICE block switched on.
  goto :fail
)
if not exist "frontend\.env" copy "frontend\.env.example" "frontend\.env" >nul

where pm2 >nul 2>nul || (
  echo Installing PM2...
  call npm install -g pm2 || goto :fail
)

echo Installing backend packages...
pushd backend
call npm ci --omit=dev || (popd & goto :fail)
popd

echo Installing frontend packages and building...
pushd frontend
call npm ci || (popd & goto :fail)
call npm run build || (popd & goto :fail)
popd

if not exist logs mkdir logs
call pm2 delete docuflow-api docuflow-web >nul 2>nul
call pm2 start ecosystem.config.cjs || goto :fail
call pm2 save || goto :fail

call "%~dp0autostart.bat" || goto :fail

set "APIPORT=5100"
for /f "tokens=1,* delims==" %%a in ('findstr /b /c:"PORT=" "backend\.env" 2^>nul') do set "APIPORT=%%b"
echo.
echo Done. Docuflow: http://localhost:%APIPORT%   (check with: pm2 list)
pause
exit /b 0

:fail
echo.
echo Setup stopped. Fix the message above and run this again.
pause
exit /b 1

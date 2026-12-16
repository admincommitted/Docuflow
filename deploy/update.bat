@echo off
REM Docuflow on the office PC - run after every new version: pulls the code,
REM installs packages, builds the frontend and restarts Docuflow. The .env files stay as they are.
setlocal
cd /d "%~dp0.."

call git pull || goto :fail

pushd backend
call npm ci --omit=dev || (popd & goto :fail)
popd

pushd frontend
call npm ci || (popd & goto :fail)
call npm run build || (popd & goto :fail)
popd

REM the separate frontend process of the first setup is not needed any more (the API serves the app)
call pm2 delete docuflow-web >nul 2>nul
call pm2 startOrReload ecosystem.config.cjs || goto :fail
call pm2 save || goto :fail

echo.
echo Updated. Check with: pm2 list
pause
exit /b 0

:fail
echo.
echo Update stopped. Fix the message above and run this again.
pause
exit /b 1

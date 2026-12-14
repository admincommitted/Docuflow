@echo off
REM Puts a small hidden starter in this user's Windows Startup folder:
REM at every login it runs "pm2 resurrect", which starts the apps saved by "pm2 save".
REM No admin rights needed. Run again if PM2 is reinstalled.
setlocal
set "PM2CMD="
for /f "delims=" %%i in ('where pm2.cmd 2^>nul') do if not defined PM2CMD set "PM2CMD=%%i"
if not defined PM2CMD (echo pm2 not found. Run: npm install -g pm2 & exit /b 1)

set "STARTER=%APPDATA%\Microsoft\Windows\Start Menu\Programs\Startup\docuflow-pm2.vbs"
> "%STARTER%" echo ' Docuflow: starts the PM2 apps saved with "pm2 save" (made by deploy\autostart.bat)
>> "%STARTER%" echo CreateObject("WScript.Shell").Run "cmd /c ""%PM2CMD%"" resurrect", 0, False

echo Auto-start set: %STARTER%
exit /b 0

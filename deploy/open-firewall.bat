@echo off
REM Lets other PCs / phones on the office network open Docuflow (the port in frontend\.env VITE_DEV_PORT, default 5180).
REM Right-click -> "Run as administrator". Run once per PC, and again after changing the port.
setlocal
set "WEBPORT=5180"
for /f "tokens=1,* delims==" %%a in ('findstr /b /c:"VITE_DEV_PORT=" "%~dp0..\frontend\.env" 2^>nul') do set "WEBPORT=%%b"

netsh advfirewall firewall delete rule name="Docuflow 5180" >nul 2>nul
netsh advfirewall firewall delete rule name="Docuflow %WEBPORT%" >nul 2>nul
netsh advfirewall firewall add rule name="Docuflow %WEBPORT%" dir=in action=allow protocol=TCP localport=%WEBPORT% profile=private,domain
if errorlevel 1 (echo Could not add the rule. Run this as administrator. & pause & exit /b 1)
echo Port %WEBPORT% is open on the office network. Other devices use: http://^<this-pc-ip^>:%WEBPORT%
ipconfig | findstr /i "IPv4"
pause

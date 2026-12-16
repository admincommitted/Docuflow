@echo off
REM Lets other PCs / phones on the office network open Docuflow (PORT in backend\.env, 5002 on the office PC).
REM Right-click -> "Run as administrator". Run once per PC, and again after changing the port.
setlocal
set "APIPORT=5100"
for /f "tokens=1,* delims==" %%a in ('findstr /b /c:"PORT=" "%~dp0..\backend\.env" 2^>nul') do set "APIPORT=%%b"

REM the old rules for the separate frontend port are not needed any more
netsh advfirewall firewall delete rule name="Docuflow 5180" >nul 2>nul
netsh advfirewall firewall delete rule name="Docuflow 3002" >nul 2>nul
netsh advfirewall firewall delete rule name="Docuflow %APIPORT%" >nul 2>nul
netsh advfirewall firewall add rule name="Docuflow %APIPORT%" dir=in action=allow protocol=TCP localport=%APIPORT% profile=private,domain
if errorlevel 1 (echo Could not add the rule. Run this as administrator. & pause & exit /b 1)
echo Port %APIPORT% is open on the office network. Other devices use: http://^<this-pc-ip^>:%APIPORT%
ipconfig | findstr /i "IPv4"
pause

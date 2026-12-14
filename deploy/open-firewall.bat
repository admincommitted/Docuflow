@echo off
REM Lets other PCs / phones on the office network open Docuflow (port 5180).
REM Right-click -> "Run as administrator". Run once per PC.
netsh advfirewall firewall delete rule name="Docuflow 5180" >nul 2>nul
netsh advfirewall firewall add rule name="Docuflow 5180" dir=in action=allow protocol=TCP localport=5180 profile=private,domain
if errorlevel 1 (echo Could not add the rule. Run this as administrator. & pause & exit /b 1)
echo Port 5180 is open on the office network. Other devices use: http://^<this-pc-ip^>:5180
ipconfig | findstr /i "IPv4"
pause

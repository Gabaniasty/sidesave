@echo off
rem ============================================================================
rem  GTA 6 Unlocks - Network Fix launcher
rem  Right-click this file and choose "Run as administrator".
rem  It self-elevates if needed, then runs GTA6-Network-Fix.ps1 next to it.
rem  It gets your PC ready to send saves to your PS5. It never touches your saves.
rem  Open source: https://github.com/Gabaniasty/sidesave (tools/)
rem ============================================================================
setlocal
set "PS1=%~dp0GTA6-Network-Fix.ps1"

rem --- is this file missing its script? -------------------------------------
if not exist "%PS1%" (
  echo Could not find GTA6-Network-Fix.ps1 next to this file.
  echo Keep both files ^(the .bat and the .ps1^) in the same folder.
  pause
  exit /b 1
)

rem --- are we admin? If not, relaunch elevated so Windows shows the UAC prompt.
net session >nul 2>&1
if %errorlevel% neq 0 (
  echo Asking Windows for administrator permission...
  powershell -NoProfile -ExecutionPolicy Bypass -Command "Start-Process -FilePath '%~f0' -Verb RunAs"
  exit /b
)

rem --- run the fix ----------------------------------------------------------
powershell -NoProfile -ExecutionPolicy Bypass -File "%PS1%"
endlocal

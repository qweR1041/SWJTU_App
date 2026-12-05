@echo off
chcp 65001 >nul
setlocal

where pwsh.exe >nul 2>nul
if errorlevel 1 (
  set "PS_EXE=powershell.exe"
) else (
  set "PS_EXE=pwsh.exe"
)

"%PS_EXE%" -NoLogo -NoProfile -ExecutionPolicy Bypass -File "%~dp0scripts\setup-signing.ps1" -Force
set "EXIT_CODE=%ERRORLEVEL%"

echo.
if not "%EXIT_CODE%"=="0" (
  echo Signing setup failed. Review the message above.
) else (
  echo Signing setup completed.
)
pause
exit /b %EXIT_CODE%

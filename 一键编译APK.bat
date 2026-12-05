@echo off
chcp 65001 >nul
setlocal

where pwsh.exe >nul 2>nul
if errorlevel 1 (
  set "PS_EXE=powershell.exe"
) else (
  set "PS_EXE=pwsh.exe"
)

"%PS_EXE%" -NoLogo -NoProfile -ExecutionPolicy Bypass -File "%~dp0scripts\build-apk.ps1" %*
set "EXIT_CODE=%ERRORLEVEL%"

echo.
if not "%EXIT_CODE%"=="0" (
  echo Build failed. Review the message above and the generated log.
) else (
  echo Build complete. The APK is in the release folder.
)
pause
exit /b %EXIT_CODE%

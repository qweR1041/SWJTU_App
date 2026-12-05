@echo off
chcp 65001 >nul
setlocal

set "PUBLISH_SCRIPT=%~dp0scripts\publish-github-release.ps1"
if not exist "%PUBLISH_SCRIPT%" (
  echo Error: scripts\publish-github-release.ps1 was not found.
  echo Keep this launcher in the project root as well as the scripts folder.
  echo Do not copy only this .bat file to another location.
  pause
  exit /b 1
)

where pwsh.exe >nul 2>nul
if errorlevel 1 (
  set "PS_EXE=powershell.exe"
) else (
  set "PS_EXE=pwsh.exe"
)

"%PS_EXE%" -NoLogo -NoProfile -ExecutionPolicy Bypass -File "%PUBLISH_SCRIPT%" %*
set "EXIT_CODE=%ERRORLEVEL%"

echo.
if not "%EXIT_CODE%"=="0" (
  echo GitHub Release publishing failed. Review the message above.
) else (
  echo GitHub Release published successfully.
)
pause
exit /b %EXIT_CODE%

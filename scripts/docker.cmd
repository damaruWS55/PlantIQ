@echo off
setlocal
set "PATH=%SystemRoot%\System32;%PATH%"
"%SystemRoot%\System32\WindowsPowerShell\v1.0\powershell.exe" -NoLogo -NoProfile -NonInteractive -ExecutionPolicy RemoteSigned -File "%~dp0docker.ps1" %*
exit /b %ERRORLEVEL%

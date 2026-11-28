@echo off
setlocal DisableDelayedExpansion
cd /d "%~dp0"
title BangBang - Choi Online (Cloudflare Tunnel)
if not exist "%~dp0runtime\python\python.exe" (
  echo Thieu Python portable. Hay kiem tra lai thu muc runtime\python.
  pause
  exit /b 1
)
if not exist "%~dp0runtime\cloudflared\cloudflared.exe" (
  echo Thieu cloudflared.exe trong runtime\cloudflared.
  pause
  exit /b 1
)
"%~dp0runtime\python\python.exe" -I -B -X utf8 "%~dp0server\online_launcher.py" %*
set "BB_EXIT=%ERRORLEVEL%"
if not "%BB_EXIT%"=="0" (
  echo.
  echo Khong khoi dong duoc che do Online. Xem thong bao phia tren.
  pause
)
exit /b %BB_EXIT%

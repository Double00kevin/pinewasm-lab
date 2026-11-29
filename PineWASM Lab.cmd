@echo off
rem PineWASM Lab: start the local dashboard (127.0.0.1 only) if it isn't running, then open it in the browser.
setlocal
cd /d "%~dp0"
set "URL=http://127.0.0.1:8765/"

where node >nul 2>nul || (
  echo Node.js is not on PATH. Install Node.js 22.18 or newer, then try again.
  pause
  exit /b 1
)
where uv >nul 2>nul || echo Note: uv is not on PATH. The dashboard opens, but runs can't start until uv is installed.

rem Already running? Just open the browser.
curl.exe -s -o nul -m 2 "%URL%api/mode" && goto open

start "PineWASM Lab server" /min node dashboard\serve.mjs --app

rem Wait up to about 30 seconds for the server to answer.
for /l %%i in (1,1,30) do (
  curl.exe -s -o nul -m 1 "%URL%api/mode" && goto open
  ping -n 2 127.0.0.1 >nul
)
echo The server didn't answer within 30 seconds. Look at the minimized "PineWASM Lab server" window for the error.
pause
exit /b 1

:open
start "" "%URL%"
endlocal

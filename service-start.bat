@echo off
setlocal
cd /d "%~dp0"
set "PORT=8001"
echo Brodyaga: http://localhost:%PORT%/audio.html
echo Press Ctrl+C to stop the server.
start "" "http://localhost:%PORT%/audio.html"
py -m http.server %PORT% --bind 127.0.0.1
pause

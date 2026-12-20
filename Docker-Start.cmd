@echo off
setlocal
cd /d "%~dp0"
if exist "%LOCALAPPDATA%\Programs\DockerDesktop\resources\bin\docker.exe" set "PATH=%LOCALAPPDATA%\Programs\DockerDesktop\resources\bin;%PATH%"
docker info --format "{{.ServerVersion}}" || goto fail
docker compose config --quiet || goto fail
docker compose up --build -d --wait --wait-timeout 120 || goto fail
curl.exe --noproxy "*" --fail --silent --show-error http://127.0.0.1:3170/healthz || goto fail
echo.
echo CodeVthManvya is ready at http://127.0.0.1:3170
start "" "http://127.0.0.1:3170"
exit /b 0
:fail
echo Startup failed. Check Docker Desktop and make sure the Node launcher is stopped.
docker compose ps
docker compose logs --tail 25 web
pause
exit /b 1

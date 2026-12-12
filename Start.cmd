@echo off
cd /d "%~dp0"
where node >nul 2>&1
if errorlevel 1 goto bundled
node server.js
goto done
:bundled
for /d %%D in ("%ProgramFiles%\WindowsApps\OpenAI.CodexPrimaryRuntime*") do if exist "%%D\dependencies\node\bin\node.exe" set "NODE_EXE=%%D\dependencies\node\bin\node.exe"
if defined NODE_EXE (
    "%NODE_EXE%" server.js
) else (
    echo Install Node.js 24 or newer and try again.
)
:done
pause

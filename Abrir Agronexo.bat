@echo off
rem Abre o Agronexo no navegador e baixa as atualizacoes sozinho. Basta dar dois cliques.
title Agronexo - nao feche esta janela
cd /d "%~dp0"
set "AGRONEXO_BAT=%~f0"

rem Na primeira vez, cria o atalho na Area de Trabalho
powershell -NoProfile -ExecutionPolicy Bypass -Command "$l = Join-Path ([Environment]::GetFolderPath('Desktop')) 'Agronexo.lnk'; if (-not (Test-Path $l)) { $s = (New-Object -ComObject WScript.Shell).CreateShortcut($l); $s.TargetPath = $env:AGRONEXO_BAT; $s.WorkingDirectory = Split-Path $env:AGRONEXO_BAT; $s.Save() }" >nul 2>nul

rem Ja esta aberto em outra janela? So mostra a pagina
curl -s -f -o nul --max-time 5 http://localhost:8080/ && start "" http://localhost:8080/ && exit /b

where node >nul 2>nul
if errorlevel 1 echo O Node.js nao foi encontrado neste computador. & pause & exit /b 1

if not exist node_modules call npm install

echo.
echo  O Agronexo esta abrindo. NAO FECHE esta janela; pode minimizar.
echo.
node scripts\dev-sync.mjs --strictPort --open & echo. & echo  O Agronexo parou. Se foi sem querer, tire um print desta janela. & pause & exit /b

$ErrorActionPreference='Stop'
Set-Location $PSScriptRoot
$bun=Join-Path $env:LOCALAPPDATA 'MiniBlogRuntime/node_modules/@oven/bun-windows-x64/bin/bun.exe'
if (!(Test-Path $bun)) { $bun=(Get-Command bun -ErrorAction Stop).Source }
& $bun app.js

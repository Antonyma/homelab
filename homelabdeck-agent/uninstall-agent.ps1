<#
.SYNOPSIS
  Detiene el agente de Homelab Deck y quita su arranque automático.
.PARAMETER RemoveConfig
  Borra también %LOCALAPPDATA%\HomelabDeck (token cifrado y log).
#>
[CmdletBinding()]
param([switch]$RemoveConfig)

$ErrorActionPreference = 'Stop'

$baseDir   = $PSScriptRoot
$configDir = Join-Path $env:LOCALAPPDATA 'HomelabDeck'
$launcher  = Join-Path ([Environment]::GetFolderPath('Startup')) 'homelabdeck-agent.vbs'

Get-CimInstance Win32_Process |
  Where-Object { $_.ProcessId -ne $PID -and $_.CommandLine -and $_.CommandLine.Contains($baseDir) } |
  ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }

if (Test-Path -LiteralPath $launcher) { Remove-Item -LiteralPath $launcher -Force }
if ($RemoveConfig -and (Test-Path -LiteralPath $configDir)) { Remove-Item -LiteralPath $configDir -Recurse -Force }

Write-Host 'Agente detenido y arranque automático eliminado.' -ForegroundColor Green

<#
.SYNOPSIS
  Instala (o actualiza) el agente de Homelab Deck para el usuario actual.
.DESCRIPTION
  1. Crea el entorno virtual .venv junto a este script e instala requirements.txt.
  2. Guarda URL, intervalo y token en %LOCALAPPDATA%\HomelabDeck\agent.json; el token
     va cifrado con DPAPI (solo tu usuario en este equipo puede descifrarlo).
  3. Envía una muestra de prueba; si la Raspberry la rechaza, no activa nada.
  4. Crea el lanzador oculto en la carpeta Inicio y arranca el agente.
  No necesita permisos de administrador. Se puede ejecutar de nuevo sin riesgo.
.PARAMETER Url
  URL base del panel (sin /api), p. ej. https://mi-pi.mi-tailnet.ts.net. Obligatoria la primera vez;
  después se reutiliza la guardada.
.PARAMETER Interval
  Segundos entre muestras (1-60).
.PARAMETER ResetToken
  Vuelve a pedir el token aunque ya haya uno guardado.
.EXAMPLE
  .\install-agent.ps1
.EXAMPLE
  .\install-agent.ps1 -ResetToken
#>
[CmdletBinding()]
param(
  [string]$Url,
  [ValidateRange(1, 60)][int]$Interval = 3,
  [switch]$ResetToken
)

$ErrorActionPreference = 'Stop'

$baseDir    = $PSScriptRoot
$venv       = Join-Path $baseDir '.venv'
$python     = Join-Path $venv 'Scripts\python.exe'
$runner     = Join-Path $baseDir 'run-agent.ps1'
$configDir  = Join-Path $env:LOCALAPPDATA 'HomelabDeck'
$configPath = Join-Path $configDir 'agent.json'
$launcher   = Join-Path ([Environment]::GetFolderPath('Startup')) 'homelabdeck-agent.vbs'

function Step([string]$Text) { Write-Host "`n> $Text" -ForegroundColor Cyan }

function Stop-Agent {
  Get-CimInstance Win32_Process |
    Where-Object { $_.ProcessId -ne $PID -and $_.CommandLine -and $_.CommandLine.Contains($baseDir) } |
    ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }
}

# 1. Entorno de Python ---------------------------------------------------------
Step 'Entorno de Python'
if (-not (Test-Path -LiteralPath $python)) {
  if (Get-Command py -ErrorAction SilentlyContinue) {
    & py -3 -m venv $venv
  } elseif (Get-Command python -ErrorAction SilentlyContinue) {
    & python -m venv $venv
  } else {
    throw 'No se encontró Python 3. Instálalo desde python.org (marca "Add python.exe to PATH").'
  }
  if (-not (Test-Path -LiteralPath $python)) { throw "No se pudo crear el entorno virtual en $venv." }
}
& $python -m pip install --quiet --disable-pip-version-check --upgrade pip
& $python -m pip install --quiet --disable-pip-version-check -r (Join-Path $baseDir 'requirements.txt')
if ($LASTEXITCODE -ne 0) { throw 'Falló la instalación de dependencias.' }
Write-Host "  $(& $python --version) en $venv"

# 2. Configuración -------------------------------------------------------------
Step 'Configuración'
New-Item -ItemType Directory -Path $configDir -Force | Out-Null
$existing = $null
if (Test-Path -LiteralPath $configPath) {
  $existing = Get-Content -Raw -LiteralPath $configPath | ConvertFrom-Json
}

if (-not $Url -and $existing -and $existing.Url) { $Url = $existing.Url }
if (-not $Url) { throw 'Indica la URL del panel: .\install-agent.ps1 -Url https://<tu-pi>.<tu-tailnet>.ts.net' }

$encryptedToken = $null
if ($existing -and $existing.Token -and -not $ResetToken) {
  $encryptedToken = $existing.Token
  Write-Host '  Se conserva el token guardado (usa -ResetToken para cambiarlo).'
} else {
  $secure = Read-Host '  Pega el DECK_AGENT_TOKEN de la Raspberry (no se verá)' -AsSecureString
  if ($secure.Length -eq 0) { throw 'El token no puede estar vacío.' }
  $encryptedToken = ConvertFrom-SecureString -SecureString $secure
}

$cleanUrl = $Url.Trim().TrimEnd('/')
if ($cleanUrl.EndsWith('/api')) { $cleanUrl = $cleanUrl.Substring(0, $cleanUrl.Length - 4) }

[ordered]@{ Url = $cleanUrl; Interval = $Interval; Token = $encryptedToken } |
  ConvertTo-Json | Set-Content -LiteralPath $configPath -Encoding UTF8
Write-Host "  $configPath -> $cleanUrl cada $Interval s"

# 3. Prueba --------------------------------------------------------------------
Step 'Enviando una muestra de prueba'
Stop-Agent
& powershell.exe -NoProfile -ExecutionPolicy Bypass -File $runner -Once
$testResult = $LASTEXITCODE
if ($testResult -eq 2) { throw 'La Raspberry rechazó el token. Vuelve a ejecutar: .\install-agent.ps1 -ResetToken' }
if ($testResult -ne 0) { throw "No se pudo contactar con $cleanUrl. Comprueba que Tailscale está conectado y que el panel responde." }

# 4. Arranque automático -------------------------------------------------------
Step 'Arranque automático'
$vbs = @"
' Lanzador oculto del agente de Homelab Deck (generado por install-agent.ps1).
CreateObject("WScript.Shell").Run "powershell.exe -NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File ""$runner""", 0, False
"@
Set-Content -LiteralPath $launcher -Value $vbs -Encoding Unicode
Write-Host "  $launcher"

Start-Process -FilePath 'wscript.exe' -ArgumentList "`"$launcher`""
Start-Sleep -Seconds 3
$running = @(Get-CimInstance Win32_Process | Where-Object { $_.CommandLine -and $_.CommandLine.Contains((Join-Path $baseDir 'agent.py')) })
if ($running.Count -ge 1) {
  Write-Host "`nOK · agente en marcha. Log: $(Join-Path $configDir 'agent.log')" -ForegroundColor Green
} else {
  Write-Warning "El agente no aparece en ejecución. Revisa $(Join-Path $configDir 'agent.log')"
}

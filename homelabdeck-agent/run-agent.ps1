<#
.SYNOPSIS
  Lanza el agente de Homelab Deck con la configuración cifrada del usuario.
.DESCRIPTION
  Lee %LOCALAPPDATA%\HomelabDeck\agent.json (lo crea install-agent.ps1), descifra el
  token con DPAPI y ejecuta agent.py en bucle, reiniciándolo si se cae. Una sola
  instancia por usuario. Log en %LOCALAPPDATA%\HomelabDeck\agent.log (rota a 1 MB).
.PARAMETER Once
  Envía una única muestra, la muestra por pantalla y sale (0 = aceptada).
#>
[CmdletBinding()]
param([switch]$Once)

$ErrorActionPreference = 'Stop'

$baseDir    = $PSScriptRoot
$configDir  = Join-Path $env:LOCALAPPDATA 'HomelabDeck'
$configPath = Join-Path $configDir 'agent.json'
$logPath    = Join-Path $configDir 'agent.log'
$python     = Join-Path $baseDir '.venv\Scripts\python.exe'
$agent      = Join-Path $baseDir 'agent.py'

if (-not (Test-Path -LiteralPath $configPath)) { throw "Falta $configPath. Ejecuta install-agent.ps1." }
if (-not (Test-Path -LiteralPath $python))     { throw "Falta el entorno virtual en $baseDir\.venv. Ejecuta install-agent.ps1." }

$config = Get-Content -Raw -LiteralPath $configPath | ConvertFrom-Json
$secure = ConvertTo-SecureString -String $config.Token

$env:DECK_URL         = $config.Url
$env:DECK_TOKEN       = [System.Net.NetworkCredential]::new('', $secure).Password
$env:AGENT_INTERVAL   = "$($config.Interval)"
$env:PYTHONUNBUFFERED = '1'
$env:PYTHONIOENCODING = 'utf-8'

if ($Once) {
  & $python $agent --once
  exit $LASTEXITCODE
}

function Write-AgentLog([string]$Line) {
  if ((Test-Path -LiteralPath $logPath) -and (Get-Item -LiteralPath $logPath).Length -gt 1MB) {
    Move-Item -LiteralPath $logPath -Destination "$logPath.1" -Force
  }
  Add-Content -LiteralPath $logPath -Value $Line -Encoding UTF8
}

$mutex = [System.Threading.Mutex]::new($false, 'Local\HomelabDeckAgent')
try {
  $acquired = $mutex.WaitOne(0)
} catch [System.Threading.AbandonedMutexException] {
  $acquired = $true  # la instancia anterior se cerró a la fuerza; el mutex pasa a ser nuestro
}
if (-not $acquired) {
  $mutex.Dispose()
  exit 0  # ya hay un agente en marcha para este usuario
}

# A partir de aquí no se aborta por errores: el bucle reinicia el agente.
$ErrorActionPreference = 'Continue'
try {
  while ($true) {
    & $python $agent 2>&1 | ForEach-Object { Write-AgentLog "$_" }
    Write-AgentLog "$(Get-Date -Format 'yyyy-MM-dd HH:mm:ss') WARNING agente detenido (código $LASTEXITCODE); reinicio en 10 s"
    Start-Sleep -Seconds 10
  }
} finally {
  $mutex.ReleaseMutex()
  $mutex.Dispose()
}

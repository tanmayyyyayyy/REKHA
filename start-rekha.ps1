param(
    [switch]$BackendChild,
    [switch]$FrontendChild
)

$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $MyInvocation.MyCommand.Path
$backend = Join-Path $root 'backend'
$frontend = Join-Path $root 'frontend'
$stateDir = Join-Path $env:LOCALAPPDATA 'REKHA'
$logDir = Join-Path $stateDir 'logs'
$keyPath = Join-Path $stateDir 'profile-recipient.key'
$authSecretPath = Join-Path $stateDir 'auth-secret.key'
$backendLog = Join-Path $logDir 'backend.log'
$frontendLog = Join-Path $logDir 'frontend.log'

function Set-RekhaFlags {
    $env:REKHA_V2_ENABLED = 'true'
    $env:REKHA_V2_STATEMENT_IMPORT = 'true'
    $env:REKHA_V2_FINANCIAL_ANALYTICS = 'true'
    $env:REKHA_V2_FINANCIAL_PROFILE = 'true'
    $env:REKHA_V2_PAYMENT_INSIGHTS = 'true'
    $env:REKHA_V2_MULTIMODAL_SCANNER = 'true'
    $env:REKHA_V2_RECOVERY_CENTRE = 'true'
    $env:DEMO_MODE = 'true'
    $env:DATABASE_URL = 'sqlite:///./rekha_local.db'
}

if ($BackendChild) {
    $ErrorActionPreference = 'Continue'
    Set-RekhaFlags
    $env:REKHA_AUTH_SECRET = (Get-Content -LiteralPath $authSecretPath -Raw).Trim()
    $env:REKHA_PROFILE_RECIPIENT_KEY = (Get-Content -LiteralPath $keyPath -Raw).Trim()
    $env:CORS_ORIGINS = 'http://127.0.0.1:5174,http://localhost:5174'
    Set-Location -LiteralPath $backend
    python -m uvicorn main:app --host 127.0.0.1 --port 8001 --no-access-log *> $backendLog
    exit $LASTEXITCODE
}

if ($FrontendChild) {
    $ErrorActionPreference = 'Continue'
    $env:VITE_REKHA_V2_ENABLED = 'true'
    $env:VITE_REKHA_V2_STATEMENT_IMPORT = 'true'
    $env:VITE_REKHA_V2_FINANCIAL_ANALYTICS = 'true'
    $env:VITE_REKHA_V2_FINANCIAL_PROFILE = 'true'
    $env:VITE_REKHA_V2_PAYMENT_INSIGHTS = 'true'
    $env:VITE_REKHA_V2_MULTIMODAL_SCANNER = 'true'
    $env:VITE_REKHA_V2_RECOVERY_CENTRE = 'true'
    $env:VITE_API_URL = 'http://127.0.0.1:8001'
    $env:REKHA_LOCAL_API_PORT = '8001'
    Set-Location -LiteralPath $frontend
    npm.cmd run dev -- --host 127.0.0.1 --port 5174 --strictPort *> $frontendLog
    exit $LASTEXITCODE
}

New-Item -ItemType Directory -Force -Path $stateDir, $logDir | Out-Null
foreach ($secretPath in @($keyPath, $authSecretPath)) {
  if (-not (Test-Path -LiteralPath $secretPath)) {
    $rng = [System.Security.Cryptography.RandomNumberGenerator]::Create()
    $bytes = New-Object byte[] 32
    $rng.GetBytes($bytes)
    $key = [Convert]::ToHexString($bytes)
    [System.IO.File]::WriteAllText($secretPath, $key, [System.Text.UTF8Encoding]::new($false))
    $rng.Dispose()
    $key = $null
    $bytes = $null
  }
}

$identity = [System.Security.Principal.WindowsIdentity]::GetCurrent().Name
& icacls.exe $stateDir /inheritance:r /grant:r "${identity}:(OI)(CI)F" 'NT AUTHORITY\SYSTEM:(OI)(CI)F' | Out-Null
if ($LASTEXITCODE -ne 0) { throw 'Could not restrict permissions on the local REKHA settings directory.' }
& icacls.exe $keyPath /inheritance:r /grant:r "${identity}:F" 'NT AUTHORITY\SYSTEM:F' | Out-Null
if ($LASTEXITCODE -ne 0) { throw 'Could not restrict permissions on the local recipient key.' }
& icacls.exe $authSecretPath /inheritance:r /grant:r "${identity}:F" 'NT AUTHORITY\SYSTEM:F' | Out-Null
if ($LASTEXITCODE -ne 0) { throw 'Could not restrict permissions on the local authentication secret.' }

Set-RekhaFlags
Set-Location -LiteralPath $backend
$env:PYTHONPATH = $backend
python -c "from alembic.config import main; main()" upgrade head
if ($LASTEXITCODE -ne 0) { throw 'Database migration failed. Existing database files were left in place.' }

function Test-LocalService([string]$url) {
    try {
        $response = Invoke-WebRequest -Uri $url -TimeoutSec 2 -UseBasicParsing
        return $response.StatusCode -ge 200 -and $response.StatusCode -lt 400
    } catch { return $false }
}

if (-not (Test-LocalService 'http://127.0.0.1:8001/api/health')) {
    $backendProcess = Start-Process -FilePath 'powershell.exe' -WindowStyle Hidden -PassThru -ArgumentList @(
        '-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', "`"$($MyInvocation.MyCommand.Path)`"", '-BackendChild'
    )
    Set-Content -LiteralPath (Join-Path $stateDir 'backend.pid') -Value $backendProcess.Id -NoNewline
}
if (-not (Test-LocalService 'http://127.0.0.1:5174/lakshman')) {
    $frontendProcess = Start-Process -FilePath 'powershell.exe' -WindowStyle Hidden -PassThru -ArgumentList @(
        '-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', "`"$($MyInvocation.MyCommand.Path)`"", '-FrontendChild'
    )
    Set-Content -LiteralPath (Join-Path $stateDir 'frontend.pid') -Value $frontendProcess.Id -NoNewline
}

$deadline = (Get-Date).AddSeconds(60)
do {
    $backendReady = Test-LocalService 'http://127.0.0.1:8001/api/health'
    $frontendReady = Test-LocalService 'http://127.0.0.1:5174/lakshman'
    if ($backendReady -and $frontendReady) { break }
    Start-Sleep -Milliseconds 500
} while ((Get-Date) -lt $deadline)

if (-not $backendReady -or -not $frontendReady) {
    Write-Host "Backend log: $backendLog"
    Write-Host "Frontend log: $frontendLog"
    throw 'REKHA did not become ready within 60 seconds.'
}

$health = Invoke-RestMethod -Uri 'http://127.0.0.1:8001/api/health' -TimeoutSec 3
Write-Host "Backend: http://127.0.0.1:8001/api/health ($($health.status))"
Write-Host 'Frontend: http://127.0.0.1:5174/lakshman'
Write-Host "Logs: $logDir"

param(
    [Parameter(Mandatory = $true)]
    [ValidateSet("Submit", "Status", "Logs", "Output", "List")]
    [string]$Action,
    [switch]$Wait,
    [int]$PollSeconds = 30,
    [int]$TimeoutMinutes = 90
)

$ErrorActionPreference = "Stop"
$repoRoot = Split-Path -Parent $PSScriptRoot
$kaggleExe = Join-Path $env:USERPROFILE ".codex\venvs\rekha-kaggle\Scripts\kaggle.exe"
$kernelDir = Join-Path $repoRoot "ml\kaggle\rekha-4b-upi-benchmark"
$kernelId = "dhruvbhargava09/rekha-4b-upi-synthetic-benchmark"
$artifactDir = Join-Path $repoRoot "ml\artifacts\upi-benchmark"

if (-not (Test-Path -LiteralPath $kaggleExe)) {
    throw "Kaggle CLI is missing from its isolated environment: $kaggleExe"
}
if (-not (Test-Path -LiteralPath (Join-Path $env:USERPROFILE ".kaggle"))) {
    Write-Warning "The Kaggle credential directory was not found. No credentials are read or printed by this script."
}

switch ($Action) {
    "Submit" {
        $metadataPath = Join-Path $kernelDir "kernel-metadata.json"
        $metadata = Get-Content -LiteralPath $metadataPath -Raw | ConvertFrom-Json
        if ($metadata.id -ne $kernelId -or $metadata.is_private -ne "true") {
            throw "Kernel metadata must retain the expected owner and private visibility."
        }
        if ($metadata.dataset_sources -notcontains "skullagos5246/upi-transactions-2024-dataset") {
            throw "The approved public dataset attachment is missing."
        }
        & $kaggleExe kernels push -p $kernelDir
        if ($LASTEXITCODE -ne 0) { throw "Kaggle kernel submission failed with exit code $LASTEXITCODE." }
        Write-Output "Submitted private kernel: https://www.kaggle.com/code/$kernelId"
    }
    "Status" {
        if (-not $Wait) {
            & $kaggleExe kernels status $kernelId
            if ($LASTEXITCODE -ne 0) { throw "Could not read Kaggle kernel status." }
            break
        }
        $deadline = (Get-Date).AddMinutes([Math]::Max(1, $TimeoutMinutes))
        do {
            $status = (& $kaggleExe kernels status $kernelId 2>&1 | Out-String).Trim()
            Write-Output $status
            if ($LASTEXITCODE -ne 0) { throw "Could not read Kaggle kernel status." }
            if ($status -match "complete|error|failed|cancelled") { break }
            Start-Sleep -Seconds ([Math]::Max(5, $PollSeconds))
        } while ((Get-Date) -lt $deadline)
        if ((Get-Date) -ge $deadline) { Write-Warning "Polling timed out. Use -Action Status to resume." }
    }
    "Logs" {
        & $kaggleExe kernels logs $kernelId
        if ($LASTEXITCODE -ne 0) { throw "Could not retrieve Kaggle kernel logs." }
    }
    "Output" {
        New-Item -ItemType Directory -Force -Path $artifactDir | Out-Null
        & $kaggleExe kernels output $kernelId -p $artifactDir
        if ($LASTEXITCODE -ne 0) { throw "Could not download Kaggle kernel outputs." }
        Write-Output "Outputs downloaded to ignored path: $artifactDir"
    }
    "List" {
        & $kaggleExe kernels list --mine --format json
        if ($LASTEXITCODE -ne 0) { throw "Could not list account kernels." }
    }
}

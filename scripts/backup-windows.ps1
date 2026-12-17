#Requires -Version 5.1
#Requires -RunAsAdministrator
<#
.SYNOPSIS
    Backs up the Nikan Hesab file portal data without touching the source tree.

.DESCRIPTION
    Stops the scheduled task, copies the data directory (uploaded files and
    uploads.json) together with .env.production.local into a timestamped
    folder on the C: drive, then restarts the task and waits for the health
    endpoint. Nothing is deleted from the data directory or the project.

.EXAMPLE
    powershell.exe -NoProfile -ExecutionPolicy RemoteSigned -File .\scripts\backup-windows.ps1

.EXAMPLE
    powershell.exe -NoProfile -ExecutionPolicy RemoteSigned -File .\scripts\backup-windows.ps1 -Destination D:\Backups
#>
[CmdletBinding()]
param(
    [string] $Destination = (Join-Path $env:SystemDrive 'NikanHesabBackups'),
    [string] $DataDirectory,
    [string] $TaskName = 'Nikan Hesab File Portal'
)

$ErrorActionPreference = 'Stop'
$Root = (Resolve-Path -LiteralPath (Join-Path $PSScriptRoot '..')).Path
$EnvFile = Join-Path $Root '.env.production.local'

$Task = Get-ScheduledTask -TaskName $TaskName -ErrorAction SilentlyContinue
$Port = $null
$BindAddress = $null

# Resolve the data directory from the registered task (installer argument
# format: "<launcher>" <port> <bind> "<dataDirectory>") unless overridden.
if (-not $PSBoundParameters.ContainsKey('DataDirectory') -or [string]::IsNullOrWhiteSpace($DataDirectory)) {
    $DataDirectory = $null
    if ($Task -and $Task.Actions.Count -gt 0) {
        $argumentLine = [string] $Task.Actions[0].Arguments
        if ($argumentLine -match '^"([^"]*)"\s+(\d+)\s+([0-9.]+)\s+"([^"]*)"') {
            $Port = [int] $Matches[2]
            $BindAddress = $Matches[3]
            $DataDirectory = $Matches[4]
        }
    }
    if (-not $DataDirectory) {
        $DataDirectory = Join-Path $env:ProgramData 'NikanHesab'
        Write-Warning 'Scheduled task arguments were not recognized; using the default data directory. Pass -DataDirectory if yours differs.'
    }
}

$DataDirectory = [IO.Path]::GetFullPath($DataDirectory)
if (-not (Test-Path -LiteralPath $DataDirectory -PathType Container)) {
    throw "Data directory not found: $DataDirectory"
}

$Stamp = Get-Date -Format 'yyyyMMdd-HHmmss'
$Target = Join-Path $Destination $Stamp
if (Test-Path -LiteralPath $Target) {
    throw "Backup folder already exists: $Target"
}

$Stopped = $false
if ($Task -and $Task.State -eq 'Running') {
    Write-Host "Stopping task '$TaskName' for a consistent copy..."
    Stop-ScheduledTask -TaskName $TaskName
    foreach ($Attempt in 1..30) {
        if ((Get-ScheduledTask -TaskName $TaskName).State -ne 'Running') { break }
        Start-Sleep -Seconds 1
    }
    if ((Get-ScheduledTask -TaskName $TaskName).State -eq 'Running') { throw 'Could not stop the server task.' }
    $Stopped = $true
}
elseif (-not $Task) {
    Write-Warning "Task '$TaskName' is not registered; stop any manually running server first for a consistent copy."
}

try {
    New-Item -ItemType Directory -Path $Target -Force | Out-Null
    Write-Host "Copying data from $DataDirectory ..."
    robocopy $DataDirectory (Join-Path $Target 'data') /E /R:2 /W:2 /MT:8 /NP /NFL /NDL /NDH
    if ($LASTEXITCODE -ge 8) { throw "robocopy failed with exit code $LASTEXITCODE." }

    if (Test-Path -LiteralPath $EnvFile -PathType Leaf) {
        Copy-Item -LiteralPath $EnvFile -Destination $Target -Force
    }
    else {
        Write-Warning ".env.production.local not found at $EnvFile; settings are not part of this backup."
    }

    $manifest = @(
        "Created:     $(Get-Date -Format 'yyyy-MM-dd HH:mm:ss')",
        "Machine:     $env:COMPUTERNAME",
        "Source data: $DataDirectory",
        "Environment: $EnvFile",
        "Task:        $TaskName (stopped for copy: $Stopped)"
    ) -join [Environment]::NewLine
    Set-Content -LiteralPath (Join-Path $Target 'backup-info.txt') -Value $manifest -Encoding UTF8
}
finally {
    if ($Stopped) {
        Write-Host "Starting task '$TaskName'..."
        Start-ScheduledTask -TaskName $TaskName
    }
}

if ($Stopped -and $Port) {
    $probe = if ($BindAddress -eq '0.0.0.0' -or [string]::IsNullOrWhiteSpace($BindAddress)) { '127.0.0.1' } else { $BindAddress }
    $url = "http://${probe}:$Port/api/health"
    $healthy = $false
    foreach ($Attempt in 1..40) {
        try {
            $health = Invoke-RestMethod -Uri $url -UseBasicParsing -TimeoutSec 3
            if ($health.ok -eq $true) { $healthy = $true; break }
        }
        catch { Start-Sleep -Seconds 1 }
    }
    if ($healthy) { Write-Host "Server is healthy at $url" }
    else { Write-Warning "Server did not answer $url. Check $DataDirectory\logs\server.log and Task Scheduler." }
}

$stats = Get-ChildItem -LiteralPath $Target -Recurse -File | Measure-Object -Property Length -Sum
Write-Host ''
Write-Host "Backup completed: $Target"
Write-Host ('Files: {0}   Size: {1:N1} MB' -f $stats.Count, ($stats.Sum / 1MB))
Write-Host "Restore: stop the task, copy the CONTENTS of the 'data' folder back into $DataDirectory (keep the existing folder so its permissions stay intact), copy .env.production.local back to the project root, then start the task."

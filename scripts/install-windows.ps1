#Requires -Version 5.1
#Requires -RunAsAdministrator
[CmdletBinding()]
param(
    [int] $Port = 0,
    [string] $BindAddress = '',
    [string] $DataDirectory = ''
)

$ErrorActionPreference = 'Stop'
$TaskName = 'Nikan Hesab File Portal'
$Root = (Resolve-Path -LiteralPath (Join-Path $PSScriptRoot '..')).Path

# Reuse the settings of an already-registered task so a plain re-run (for
# example after git pull) keeps the previous bind address, port, and data
# folder instead of resetting them to the defaults. Explicit parameters win.
$ExistingTask = Get-ScheduledTask -TaskName $TaskName -ErrorAction SilentlyContinue
if ($ExistingTask -and $ExistingTask.Actions.Count -gt 0) {
    $argumentLine = [string] $ExistingTask.Actions[0].Arguments
    if ($argumentLine -match '^"([^"]*)"\s+(\d+)\s+([0-9.]+)\s+"([^"]*)"') {
        if (-not $PSBoundParameters.ContainsKey('Port')) { $Port = [int] $Matches[2] }
        if (-not $PSBoundParameters.ContainsKey('BindAddress')) { $BindAddress = $Matches[3] }
        if (-not $PSBoundParameters.ContainsKey('DataDirectory')) { $DataDirectory = $Matches[4] }
    }
}
if ($Port -le 0) { $Port = 3000 }
if ($Port -gt 65535) { throw 'Port must be between 1 and 65535.' }
if ([string]::IsNullOrWhiteSpace($BindAddress)) { $BindAddress = '127.0.0.1' }
if ([string]::IsNullOrWhiteSpace($DataDirectory)) { $DataDirectory = Join-Path $env:ProgramData 'NikanHesab' }

$DataDirectory = [IO.Path]::GetFullPath($DataDirectory).TrimEnd('\')
$Prefix = $Root.TrimEnd('\') + '\'
if ($DataDirectory.Length -le 3 -or $DataDirectory -eq $env:ProgramData -or $DataDirectory -eq $Root -or $DataDirectory.StartsWith($Prefix, [StringComparison]::OrdinalIgnoreCase) -or $Prefix.StartsWith(($DataDirectory + '\'), [StringComparison]::OrdinalIgnoreCase)) {
    throw 'Choose a dedicated DataDirectory outside the project, such as C:\ProgramData\NikanHesab.'
}
$Ip = $null
if (-not [Net.IPAddress]::TryParse($BindAddress, [ref]$Ip) -or $Ip.AddressFamily -ne [Net.Sockets.AddressFamily]::InterNetwork) {
    throw 'BindAddress must be an IPv4 address (default: 127.0.0.1 for a local P2P agent).'
}
$BindAddress = $Ip.ToString()
$NodePath = (Get-Command node.exe -ErrorAction Stop).Source
$NpmPath = (Get-Command npm.cmd -ErrorAction Stop).Source
$Major = & $NodePath -p "process.versions.node.split('.')[0]"
if ($LASTEXITCODE -ne 0 -or [int]$Major -lt 22) { throw 'Install Node.js 22 or a newer LTS system-wide.' }
$EnvFile = Join-Path $Root '.env.production.local'
if (-not (Test-Path -LiteralPath $EnvFile -PathType Leaf)) { throw 'Create .env.production.local with ADMIN_PASSWORD first. See docs/windows-deployment.md.' }

$LocalService = [Security.Principal.SecurityIdentifier]::new('S-1-5-19')
$LocalSystem = [Security.Principal.SecurityIdentifier]::new('S-1-5-18')
$Administrators = [Security.Principal.SecurityIdentifier]::new('S-1-5-32-544')

function Protect-AppData([string]$Target, [bool]$Directory) {
    $Acl = Get-Acl -LiteralPath $Target
    $Acl.SetAccessRuleProtection($true, $false)
    foreach ($Entry in @($Acl.Access)) { $Acl.RemoveAccessRuleSpecific($Entry) }
    $Inheritance = if ($Directory) { [Security.AccessControl.InheritanceFlags]'ContainerInherit,ObjectInherit' } else { [Security.AccessControl.InheritanceFlags]::None }
    foreach ($Identity in @($Administrators, $LocalSystem, $LocalService)) {
        $Rights = if ($Identity -eq $LocalService) {
            if ($Directory) { [Security.AccessControl.FileSystemRights]::Modify } else { [Security.AccessControl.FileSystemRights]::Read }
        } else { [Security.AccessControl.FileSystemRights]::FullControl }
        $Rule = [Security.AccessControl.FileSystemAccessRule]::new($Identity, $Rights, $Inheritance, [Security.AccessControl.PropagationFlags]::None, [Security.AccessControl.AccessControlType]::Allow)
        $Acl.SetAccessRule($Rule)
    }
    Set-Acl -LiteralPath $Target -AclObject $Acl
}

Protect-AppData $EnvFile $false

if ($ExistingTask -and $ExistingTask.State -eq 'Running') {
    Stop-ScheduledTask -TaskName $TaskName
    foreach ($Attempt in 1..10) {
        if ((Get-ScheduledTask -TaskName $TaskName).State -ne 'Running') { break }
        Start-Sleep -Seconds 1
    }
    if ((Get-ScheduledTask -TaskName $TaskName).State -eq 'Running') { throw 'Could not stop the previous server task.' }
}

Push-Location $Root
$SavedNodeEnv = $env:NODE_ENV
try {
    $env:NODE_ENV = 'production'
    & $NpmPath ci --include=dev
    if ($LASTEXITCODE -ne 0) { throw 'npm ci failed.' }
    & $NodePath -e "require('@next/env').loadEnvConfig(process.cwd()); const p = process.env.ADMIN_PASSWORD || ''; if (Buffer.byteLength(p) < 12 || Buffer.byteLength(p) > 1024) process.exit(1); if (process.env.ALLOW_INSECURE_HTTP === 'true') console.warn('WARNING: insecure HTTP login is enabled. Passwords and uploads are not encrypted in transit.')"
    if ($LASTEXITCODE -ne 0) { throw 'Set ADMIN_PASSWORD to a password of 12 to 1024 bytes in .env.production.local.' }
    & $NpmPath run build
    if ($LASTEXITCODE -ne 0) { throw 'Production build failed.' }
} finally {
    $env:NODE_ENV = $SavedNodeEnv
    Pop-Location
}

New-Item -ItemType Directory -Path $DataDirectory -Force | Out-Null
Protect-AppData $DataDirectory $true
$Cache = Join-Path $Root '.next\cache'
New-Item -ItemType Directory -Path $Cache -Force | Out-Null
& icacls.exe $Root '/grant:r' '*S-1-5-19:(OI)(CI)RX' | Out-Null
if ($LASTEXITCODE -ne 0) { throw 'Could not grant Local Service access to the build.' }
& icacls.exe $Cache '/grant:r' '*S-1-5-19:(OI)(CI)M' | Out-Null
if ($LASTEXITCODE -ne 0) { throw 'Could not grant Local Service access to the cache.' }

$Launcher = Join-Path $Root 'scripts\start-server.cjs'
$Action = New-ScheduledTaskAction -Execute $NodePath -Argument ('"{0}" {1} {2} "{3}"' -f $Launcher, $Port, $BindAddress, $DataDirectory) -WorkingDirectory $Root
$Startup = New-ScheduledTaskTrigger -AtStartup
$DailyRecovery = New-ScheduledTaskTrigger -Daily -At '03:00'
$Settings = New-ScheduledTaskSettingsSet -ExecutionTimeLimit ([TimeSpan]::Zero) -StartWhenAvailable -RestartCount 999 -RestartInterval (New-TimeSpan -Minutes 1) -MultipleInstances IgnoreNew -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries
$Principal = New-ScheduledTaskPrincipal -UserId ($LocalService.Translate([Security.Principal.NTAccount]).Value) -LogonType ServiceAccount -RunLevel Limited
Register-ScheduledTask -TaskName $TaskName -Action $Action -Trigger @($Startup, $DailyRecovery) -Settings $Settings -Principal $Principal -Description 'Starts the Nikan Hesab file portal at boot and restarts it on failure.' -Force | Out-Null
Start-ScheduledTask -TaskName $TaskName

$ProbeAddress = if ($BindAddress -eq '0.0.0.0') { '127.0.0.1' } else { $BindAddress }
$Url = "http://${ProbeAddress}:$Port"
$Healthy = $false
foreach ($Attempt in 1..40) {
    try {
        $Health = Invoke-RestMethod -Uri "$Url/api/health" -UseBasicParsing -TimeoutSec 3
        if ($Health.ok -eq $true) { $Healthy = $true; break }
    } catch { Start-Sleep -Seconds 1 }
}
if (-not $Healthy) { throw "The task was registered, but $Url/api/health did not respond. See $DataDirectory\logs\server.log and Task Scheduler." }
Write-Host "Running at $Url. Connect your HTTPS P2P tunnel to this address. Admin: /login."

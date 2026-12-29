param([switch]$NoPause)
. (Join-Path $PSScriptRoot 'server-management.common.ps1')
Assert-Administrator $PSCommandPath $(if ($NoPause) { @('-NoPause') } else { @() })
$config = Get-ManagementConfiguration
$vmName = Get-Value $config 'EvaluatorVmName' 'DevCraft-Evaluator'
try {
    $vm = Get-VM -Name $vmName -ErrorAction Stop
    Set-VM -Name $vmName -AutomaticStartAction Nothing -ErrorAction Stop
    Write-Result 'Hyper-V auto-start' 'GREEN' "$vmName set to manual start"
} catch {
    Write-Result 'Hyper-V auto-start' 'RED' $_.Exception.Message
    if (-not $NoPause) { Pause-ForDesktop }
    exit 1
}
try {
    Ensure-TailscaleDaemon ([int](Get-Value $config 'StartTimeoutSeconds' '180'))
    Disable-Funnel
    Write-Result 'Persistent Funnel' 'GREEN' 'Disabled'
} catch {
    Write-Result 'Persistent Funnel' 'RED' $_.Exception.Message
    if (-not $NoPause) { Pause-ForDesktop }
    exit 1
}
Write-Host 'Manual-start policy configured. Docker Desktop itself was not changed because it may serve unrelated workloads.' -ForegroundColor Green
if (-not $NoPause) { Pause-ForDesktop }

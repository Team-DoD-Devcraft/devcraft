param([switch]$NoPause)
. (Join-Path $PSScriptRoot 'server-management.common.ps1')
Assert-Administrator $PSCommandPath $(if ($NoPause) { @('-NoPause') } else { @() })
$config = Get-ManagementConfiguration
Enter-LifecycleLock
$failed = @()
try {
    $ErrorActionPreference = 'Stop'
    Write-Host 'DevCraft stop' -ForegroundColor Cyan
    try { Ensure-TailscaleDaemon ([int](Get-Value $config 'StopTimeoutSeconds' '90')) }
    catch { $failed += 'Tailscale daemon could not initialize for persistent Funnel cleanup.' }
    try { Disable-Funnel; Write-Result 'Tailscale Funnel' 'GREEN' 'Disabled' } catch { $failed += "Funnel: $($_.Exception.Message)"; Write-Result 'Tailscale Funnel' 'RED' $_.Exception.Message }
    try {
        $engineState = Get-DockerEngineState
        if ($engineState -eq 'Ready') {
            Invoke-Docker @('compose', '--project-directory', $script:DeploymentDirectory, '-f', $script:ComposeFile, 'stop', '--timeout', '30', 'gateway', 'arena', 'auth')
            Write-Result 'DevCraft services' 'GREEN' 'Stopped; images, volumes and networks preserved'
        } elseif ($engineState -eq 'Offline') { Write-Result 'DevCraft services' 'YELLOW' 'Docker unavailable; no running engine detected' }
        else { throw 'Docker engine inspection failed or timed out; shutdown cannot be verified.' }
    } catch { $failed += "Compose: $($_.Exception.Message)"; Write-Result 'DevCraft services' 'RED' $_.Exception.Message }
    try {
        $vmName = Get-Value $config 'EvaluatorVmName' 'DevCraft-Evaluator'
        $vm = Get-VM -Name $vmName -ErrorAction Stop
        Wait-Until { [string](Get-VM -Name $vmName).State -in @('Running', 'Paused', 'Off', 'Saved') } ([int](Get-Value $config 'StopTimeoutSeconds' '90')) 'stable evaluator VM state'
        $vm = Get-VM -Name $vmName -ErrorAction Stop
        if ([string]$vm.State -eq 'Paused') { Resume-VM -Name $vmName | Out-Null }
        if ([string]$vm.State -in @('Running', 'Paused')) {
            Stop-VM -Name $vmName -Confirm:$false
            Wait-Until { ([string](Get-VM -Name $vmName).State -eq 'Off') } ([int](Get-Value $config 'StopTimeoutSeconds' '90')) 'evaluator VM graceful shutdown'
        }
        Write-Result 'Evaluator VM' 'GREEN' 'Stopped'
    } catch { $failed += "Evaluator VM: $($_.Exception.Message)"; Write-Result 'Evaluator VM' 'RED' $_.Exception.Message }
    # Docker Desktop can host unrelated workloads, including containers without
    # a devcraft prefix. Only stop Desktop after a successful empty-engine query.
    if ((Get-Value $config 'StopDockerDesktopWhenIdle' 'false').ToLowerInvariant() -eq 'true' -and (Get-DockerEngineState) -eq 'Ready') {
        $docker = Get-DockerPath
        $query = Invoke-BoundedCommand $docker @('ps', '-q')
        if ($query.ExitCode -eq 0 -and [string]::IsNullOrWhiteSpace($query.Output)) {
            $query = Invoke-BoundedCommand $docker @('desktop', 'stop') '' ([int](Get-Value $config 'StopTimeoutSeconds' '90'))
            if ($query.ExitCode -ne 0) { $failed += 'Docker Desktop graceful stop failed.' }
        } else { Write-Result 'Docker Desktop' 'YELLOW' 'Left running; workloads remain or could not be inspected' }
    } else { Write-Result 'Docker Desktop' 'YELLOW' 'Left unchanged by configuration or unavailable' }
    Set-LifecycleState $(if ($failed.Count -eq 0) { 'STOPPED' } else { 'FAILED' })
    if ($failed.Count -eq 0) { Write-Host "`nSUCCESS: DevCraft is stopped and no public Funnel is configured." -ForegroundColor Green } else { Write-Host ("`nSTOP COMPLETED WITH WARNINGS:`n" + ($failed -join "`n")) -ForegroundColor Yellow }
    if (-not $NoPause) { Pause-ForDesktop }
    exit $(if($failed.Count -eq 0){0}else{1})
} catch {
    Write-Result 'DevCraft stop' 'RED' $_.Exception.Message
    if (-not $NoPause) { Pause-ForDesktop }
    exit 1
}

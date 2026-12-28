param([switch]$NoPause)
. (Join-Path $PSScriptRoot 'server-management.common.ps1')
. (Join-Path $PSScriptRoot 'release.common.ps1')
Assert-Administrator $PSCommandPath $(if ($NoPause) { @('-NoPause') } else { @() })
$config = Get-ManagementConfiguration
Enter-LifecycleLock
try {
    $ErrorActionPreference = 'Stop'
    Set-LifecycleState 'STARTING'
    Write-Host 'DevCraft start' -ForegroundColor Cyan
    $timeout = [int](Get-Value $config 'StartTimeoutSeconds' '180')
    # Bring up the daemon before clearing any old persistent exposure. No
    # DevCraft VM or containers are started until that reset succeeds.
    Ensure-TailscaleDaemon $timeout
    Disable-Funnel

    $vm = Get-VM -Name (Get-Value $config 'EvaluatorVmName' 'DevCraft-Evaluator') -ErrorAction Stop
    if ([string]$vm.AutomaticStartAction -ne 'Nothing') { throw 'Evaluator VM must use AutomaticStartAction Nothing. Run configure-manual-start.ps1 first.' }
    if ([string]$vm.State -eq 'Paused') { Resume-VM -Name $vm.Name | Out-Null }
    elseif ([string]$vm.State -in @('Off', 'Saved')) { Start-VM -Name $vm.Name | Out-Null }
    Wait-Until { ([string](Get-VM -Name $vm.Name).State -eq 'Running') } $timeout 'evaluator VM startup/restoration'
    $envFiles = Get-DeploymentEnvFiles
    $arenaEnv = Read-DotEnv $envFiles.Arena
    Wait-Until { $null = Assert-WorkerMatchesVm $vm.Name $arenaEnv; $true } $timeout 'dedicated evaluator switch, adapter, host address and route'
    $worker = Assert-WorkerMatchesVm $vm.Name $arenaEnv
    Wait-Until { Test-TcpPort $worker.Endpoint.DnsSafeHost $worker.Endpoint.Port } $timeout 'dedicated evaluator network accessibility'
    Write-Result 'Evaluator VM' 'GREEN' ("Running: configured endpoint " + $worker.Endpoint.Authority)

    if (-not (Test-DockerEngine)) {
        if (-not (Get-Process 'Docker Desktop' -ErrorAction SilentlyContinue)) {
            $dockerDesktop = Get-DockerDesktopPath
            if (-not $dockerDesktop) { throw 'Docker Engine is unavailable and Docker Desktop could not be located.' }
            Start-Process -FilePath $dockerDesktop -WorkingDirectory (Split-Path -Parent $dockerDesktop) -WindowStyle Hidden | Out-Null
        }
    }
    Wait-DockerEngine ([int](Get-Value $config 'StartTimeoutSeconds' '180'))
    Write-Result 'Docker Engine' 'GREEN' 'Ready'

    $caPath = Join-Path $script:DeploymentDirectory 'secrets\auth-ca.pem'
    Wait-Until { Test-WorkerHealth $worker.Endpoint $caPath (Get-Value $config 'WorkerHealthPath' '/health') } $timeout 'evaluator HTTPS health with trusted CA'
    Wait-Until { Test-WorkerAuthenticated $worker.Endpoint $caPath } $timeout 'authenticated evaluator worker readiness'
    $digest = Get-Value $arenaEnv 'EVALUATOR_RUNTIME_DIGEST'
    if ($digest -notmatch '^sha256:[0-9a-f]{64}$') { throw 'EVALUATOR_RUNTIME_DIGEST is missing or not a pinned digest.' }
    Write-Result 'Evaluator worker' 'GREEN' ("Healthy; pinned runtime $digest")

    $tailscale = Ensure-Tailscale ([int](Get-Value $config 'StartTimeoutSeconds' '180'))
    Wait-Until { $null = Get-PublicOrigin; $true } $timeout 'Tailscale hostname discovery'
    $origin = Get-PublicOrigin
    $authEnv = Read-DotEnv $envFiles.Auth
    $arenaOrigin = Get-Value $arenaEnv 'FRONTEND_URL'
    $authOrigin = Get-Value $authEnv 'FRONTEND_ORIGIN'
    if ($arenaOrigin -ne $origin -or $authOrigin -ne $origin) { throw "Deployment origins do not match current Tailscale origin '$origin'." }
    Write-Result 'Public origin' 'GREEN' $origin

    $docker = Get-DockerPath
    $releaseState = Read-ReleaseState
    if ($releaseState.current) {
        Assert-EvaluatorCompatibility $releaseState.current.manifest $releaseState.current
        Select-ReleaseImages $releaseState.current
        foreach ($name in $script:services) {
            if ((Read-DockerValue @('image','inspect','--format','{{.Id}}',$releaseState.current.refs.$name)) -cne $releaseState.current.ids.$name) { throw "Verified $name image unavailable." }
        }
    }
    $composeQuery = Invoke-BoundedCommand $docker @('compose', '--project-directory', $script:DeploymentDirectory, '-f', $script:ComposeFile, 'config', '--format', 'json')
    if ($composeQuery.ExitCode -ne 0) { throw 'Compose configuration validation failed.' }
    $composeConfig = $composeQuery.Output | ConvertFrom-Json
    foreach ($name in @('auth', 'arena', 'gateway')) {
        $definition = Get-ObjectProperty (Get-ObjectProperty $composeConfig 'services') $name
        if ((Get-ObjectProperty $definition 'restart') -ne 'no') { throw "Compose $name must retain restart: no." }
    }
    Invoke-Docker @('compose', '--project-directory', $script:DeploymentDirectory, '-f', $script:ComposeFile, 'up', '-d', '--no-build', '--pull', 'never', 'auth', 'arena', 'gateway')
    Wait-Until { Test-ComposeHealthy @('auth', 'arena', 'gateway') } ([int](Get-Value $config 'StartTimeoutSeconds' '180')) 'DevCraft Compose health'
    if ($releaseState.interrupted) { Invoke-Docker ($script:composeArgs + @('exec','-T','gateway','nginx','-s','reload')) }
    Wait-Until { Test-ApplicationReadiness (Get-Value $config 'GatewayPort' '8080') } $timeout 'gateway, Auth and Arena readiness'
    Wait-Until { Test-WorkerFromCompose } $timeout 'authenticated HTTPS worker call from the Arena container'
    Write-Result 'DevCraft services' 'GREEN' 'Gateway, Auth and Arena healthy'
    if ($releaseState.current) { $null = Confirm-InstalledImages $releaseState.current }
    if ($releaseState.interrupted) {
        $releaseState.staged = $null
        $releaseState.interrupted = $false
        Save-ReleaseState $releaseState
        Write-Host 'Recovered last verified release.'
    }
    if ($releaseState.staged) {
        Invoke-ReleaseTransaction $releaseState $releaseState.staged $false $origin
    } else {
        if ((Get-PublicOrigin) -ne $origin) { throw 'Tailscale origin changed during startup; retry.' }
        Enable-Funnel (Get-Value $config 'GatewayPort' '8080')
    }
    Write-Result 'Tailscale Funnel' 'GREEN' 'Enabled after all checks passed'
    Set-LifecycleState 'RUNNING'
    Write-Host "`nSUCCESS: DevCraft is online at $origin" -ForegroundColor Green
    if (-not $NoPause) { Pause-ForDesktop }
    exit 0
} catch {
    $failure = $_.Exception.Message
    try { Disable-Funnel } catch {
        Write-Result 'Funnel cleanup' 'RED' 'Reset failed; stopping the DevCraft gateway to close public application access.'
        try { Invoke-Docker @('compose', '--project-directory', $script:DeploymentDirectory, '-f', $script:ComposeFile, 'stop', '--timeout', '10', 'gateway') } catch { Write-Result 'Gateway cleanup' 'RED' 'Could not confirm gateway shutdown. Run Stop again as administrator.' }
    }
    Set-LifecycleState 'FAILED'
    Write-Result 'DevCraft start' 'RED' $failure
    Write-Host 'Recovery: inspect server-status.ps1, verify the evaluator VM IP/certificate/firewall, then retry.' -ForegroundColor Yellow
    if (-not $NoPause) { Pause-ForDesktop }
    exit 1
}

# Offline regression tests. No Hyper-V, Docker, Tailscale or network changes.
$ErrorActionPreference = 'Stop'
$common = Join-Path $PSScriptRoot 'server-management.common.ps1'
$count = 0
function Assert-Equal($Actual, $Expected, [string]$Description) {
    if ($Actual -ne $Expected) { throw "FAIL: $Description (expected $Expected, got $Actual)" }
    Write-Host "PASS: $Description"
    $script:count++
}
function Assert-Throws([scriptblock]$Action, [string]$Description) {
    $threw = $false
    try { $null = & $Action } catch { $threw = $true }
    Assert-Equal $threw $true $Description
}

& {
    . $common
    $directory = Join-Path ([IO.Path]::GetTempPath()) ('devcraft-config-' + [guid]::NewGuid().ToString('N'))
    New-Item -ItemType Directory $directory | Out-Null
    try {
        $script:ManagementEnv = Join-Path $directory 'management.env'
        @('START_TIMEOUT_SECONDS=7', 'EVALUATOR_ADAPTER_MAC=00155DAABBCC') | Set-Content $script:ManagementEnv
        $config = Get-ManagementConfiguration
        Assert-Equal $config.StartTimeoutSeconds '7' 'underscore runtime timeout overrides default'
        Assert-Equal $config.EvaluatorAdapterMac '00155DAABBCC' 'underscore adapter MAC is mapped'
        Assert-Equal $config.EvaluatorWorkerIp '' 'no built-in deployment IP fallback'
    } finally { Remove-Item -LiteralPath $directory -Recurse -Force }
}

& {
    . $common
    $directory = Join-Path ([IO.Path]::GetTempPath()) ('devcraft-compose-' + [guid]::NewGuid().ToString('N'))
    New-Item -ItemType Directory $directory | Out-Null
    try {
        $script:LocalDotEnv = Join-Path $directory '.env'
        'SECRETS_DIR=./machine-secrets' | Set-Content $script:LocalDotEnv
        Assert-Equal (Get-SecretPath 'auth-ca.pem') (Join-Path $script:DeploymentDirectory 'machine-secrets\auth-ca.pem') 'secret probes use active Compose SECRETS_DIR'
        function Get-DockerPath { 'fixture-docker' }
        function Invoke-BoundedCommand { @{ ExitCode = 0; Output = '{"services":{"gateway":{"ports":[{"published":9123,"target":80}]}}}' } }
        Assert-Equal (Get-ComposeGatewayPort) '9123' 'gateway probe port comes from Compose configuration'
    } finally { Remove-Item -LiteralPath $directory -Recurse -Force }
}

& {
    . $common
    function Get-ManagementConfiguration {
        return @{ EvaluatorWorkerIp = '192.168.77.2'; EvaluatorWorkerPort = '5013'; EvaluatorNetworkSwitch = 'Test-Internal';
            EvaluatorNetworkAdapter = 'Dedicated'; EvaluatorAdapterMac = '00155DAABBCC'; EvaluatorNetworkCidr = '192.168.77.0/24'; EvaluatorHostIp = '192.168.77.1' }
    }
    function Get-VMSwitch { [pscustomobject]@{ SwitchType = 'Internal' } }
    function Get-VMNetworkAdapter {
        param($VMName, $Name)
        if ($Name -ne 'Dedicated') { throw 'Must select the dedicated adapter by name.' }
        [pscustomobject]@{ SwitchName = 'Test-Internal'; MacAddress = '00155DAABBCC'; IPAddresses = @() }
    }
    function Get-NetNeighbor { throw 'Neighbor discovery must never be used for endpoint selection.' }
    function Get-NetIPAddress { [pscustomobject]@{ IPAddress = '192.168.77.1'; PrefixLength = 24; InterfaceIndex = 42; AddressState = 'Preferred' } }
    function Get-NetRoute { [pscustomobject]@{ DestinationPrefix = '192.168.77.0/24'; NextHop = '0.0.0.0' } }
    function Find-NetRoute { [pscustomobject]@{ IPAddress = '192.168.77.1'; InterfaceIndex = 42 } }
    $arena = @{ EVALUATOR_WORKER_URL = 'https://192.168.77.2:5013/evaluate' }
    $worker = Assert-WorkerMatchesVm 'TestVM' $arena
    Assert-Equal $worker.Endpoint.Host '192.168.77.2' 'empty Hyper-V IPAddresses preserves configured endpoint'
    $arena.EVALUATOR_WORKER_URL = 'https://172.20.0.10:5013/evaluate'
    Assert-Throws { Assert-WorkerMatchesVm 'TestVM' $arena } 'Default Switch endpoint is rejected'
    $arena.EVALUATOR_WORKER_URL = 'https://192.168.77.2:5013/evaluate'
    function Find-NetRoute { [pscustomobject]@{ IPAddress = '172.20.0.1'; InterfaceIndex = 99 } }
    Assert-Throws { Assert-WorkerMatchesVm 'TestVM' $arena } 'unrelated selected route is rejected'
    function Find-NetRoute { [pscustomobject]@{ IPAddress = '192.168.77.1'; InterfaceIndex = 42 } }
    function Get-VMNetworkAdapter { [pscustomobject]@{ SwitchName = 'Test-Internal'; MacAddress = '00155DFFFFFF'; IPAddresses = @() } }
    Assert-Throws { Assert-WorkerMatchesVm 'TestVM' $arena } 'wrong dedicated adapter MAC is rejected'
    Assert-Equal (Test-AddressInCidr '192.168.78.2' '192.168.77.0/24') $false 'address outside subnet rejected'
    Assert-Equal (Test-AddressInCidr '192.168.77.255' '192.168.77.0/24') $false 'broadcast address rejected'
}

& {
    . $common
    function Get-ManagementConfiguration { @{ EvaluatorVmName = 'TestVM' } }
    function Get-VM { [pscustomobject]@{ State = $script:testVmState } }
    function Test-DockerEngine { $false }
    function Get-TailscaleStatus { return $script:testTs }
    function Test-ManagedFunnel { $false }
    function Get-FunnelStatusText { 'No serve config' }
    function Read-ManagementState { return $script:testLifecycle }
    function Get-CimInstance { [pscustomobject]@{ LastBootUpTime = [datetime]'2026-01-01T00:00:00Z' } }
    function Get-ManagedProcess { $script:testLiveProcess }
    function Assert-WorkerMatchesVm { throw 'Worker unavailable' }
    function Get-DeploymentEnvFiles { @{ Arena = 'unused-test-arena.env' } }
    function Read-DotEnv { @{} }
    $script:testVmState = 'Off'
    $script:testTs = [pscustomobject]@{ BackendState = 'NoState' }
    $script:testLifecycle = $null
    $script:testLiveProcess = $null
    $result = Get-DevCraftStatus
    Assert-Equal $result.State 'STOPPED' 'VM stopped and Docker unavailable is STOPPED under StrictMode'
    Assert-Equal (@($result.Rows | Where-Object { $_.Label -eq 'Tailscale' })[0].Detail -like 'Initializing*') $true 'NoState is initializing without Self'
    Assert-Throws { Get-PublicOrigin } 'NoState origin fails with controlled initialization message'
    $script:testTs = [pscustomobject]@{ BackendState = 'Running'; Self = [pscustomobject]@{} }
    Assert-Equal (Get-DevCraftStatus).State 'STOPPED' 'missing Self.DNSName does not throw in status'
    Assert-Throws { Get-PublicOrigin } 'missing DNSName remains a readiness failure'
    $script:testTs = [pscustomobject]@{ BackendState = 'Running'; Self = [pscustomobject]@{ DNSName = 'test.example.' } }
    Assert-Equal (Get-PublicOrigin) 'https://test.example' 'public origin uses discovered hostname'
    $script:testVmState = 'Restoring'
    Assert-Equal (Get-DevCraftStatus).State 'STARTING' 'VM restoration is STARTING'
    $script:testVmState = 'Running'
    Assert-Equal (Get-DevCraftStatus).State 'DEGRADED' 'partial running infrastructure is DEGRADED'
    $boot = ([datetime]'2026-01-01T00:00:00Z').ToUniversalTime().ToString('o')
    $script:testLifecycle = [pscustomobject]@{ State = 'FAILED'; Boot = $boot }
    Assert-Equal (Get-DevCraftStatus).State 'FAILED' 'failed startup is FAILED'
    $script:testLifecycle = [pscustomobject]@{ State = 'STARTING'; Boot = $boot }
    $script:testLiveProcess = [pscustomobject]@{ Id = 123 }
    Assert-Equal (Get-DevCraftStatus).State 'STARTING' 'live startup operation is STARTING'
    $script:testLiveProcess = $null
    Assert-Equal (Get-DevCraftStatus).State 'FAILED' 'interrupted startup is FAILED'
    $script:testVmState = 'Off'
    $script:testLifecycle = [pscustomobject]@{ State = 'FAILED'; Boot = 'old-boot' }
    Assert-Equal (Get-DevCraftStatus).State 'STOPPED' 'previous boot failure does not override stopped status'
    $script:testLifecycle = $null
    function Test-DockerEngine { $true }
    function Get-DockerPath { 'mock-docker.exe' }
    function Invoke-BoundedCommand {
        param($FilePath, $Arguments)
        if ($Arguments -contains 'ps') { return @{ ExitCode = 0; Output = '' } }
        return @{ ExitCode = 0; Output = 'healthy' }
    }
    Assert-Equal (Get-DevCraftStatus).State 'STOPPED' 'empty Compose query is safe under StrictMode'
    function Invoke-BoundedCommand {
        param($FilePath, $Arguments)
        if ($Arguments -contains 'ps') { return @{ ExitCode = 0; Output = 'mock-container' } }
        return @{ ExitCode = 0; Output = 'healthy' }
    }
    $script:testVmState = 'Running'
    function Assert-WorkerMatchesVm { @{ Endpoint = [uri]'https://192.168.77.2:5013/evaluate' } }
    function Test-WorkerHealth { $true }
    function Test-WorkerAuthenticated { $true }
    function Test-ApplicationReadiness { $true }
    function Get-ComposeGatewayPort { '8080' }
    function Test-WorkerFromCompose { $true }
    function Test-ManagedFunnel { $true }
    Assert-Equal (Get-DevCraftStatus).State 'RUNNING' 'all authenticated readiness checks and managed Funnel are RUNNING'
    function Test-WorkerFromCompose { $false }
    Assert-Equal (Get-DevCraftStatus).State 'DEGRADED' 'failed Arena-to-worker verification is DEGRADED'
}

& {
    . $common
    Assert-Equal (@(Wait-Until { $true } 1 'already ready').Count) 0 'successful waits do not emit standalone True'
    $clock = [Diagnostics.Stopwatch]::StartNew()
    $result = Invoke-BoundedCommand (Join-Path $PSHOME 'powershell.exe') @('-NoProfile', '-Command', 'Start-Sleep -Seconds 20') '' 1
    Assert-Equal $result.ExitCode -1 'native command timeout is bounded'
    Assert-Equal ($clock.Elapsed.TotalSeconds -lt 5) $true 'timeout returns promptly'
}
Write-Host "All $count server-management regression checks passed on Windows PowerShell $($PSVersionTable.PSVersion)."

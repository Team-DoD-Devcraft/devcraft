# Invoked by test-releases.ps1 with a synthetic, validated staged manifest.
param([Parameter(Mandatory)]$Target)
$ErrorActionPreference = 'Stop'
$fixture = Join-Path ([IO.Path]::GetTempPath()) ('devcraft-start-test-' + [guid]::NewGuid())
$bin = New-Item -ItemType Directory (Join-Path $fixture 'scripts') -Force
try {
    foreach ($file in @('start-server.ps1','stop-server.ps1','server-status.ps1','release.common.ps1','server-management.common.ps1')) {
        Copy-Item (Join-Path $PSScriptRoot $file) $bin.FullName
    }
    $stateDir = New-Item -ItemType Directory (Join-Path $fixture '.state')
    $envDir = New-Item -ItemType Directory (Join-Path $fixture 'env')
    'FRONTEND_ORIGIN=https://fixture.invalid' | Set-Content (Join-Path $envDir.FullName 'auth.env')
    @('FRONTEND_URL=https://fixture.invalid', "EVALUATOR_RUNTIME_DIGEST=$($Target.manifest.runtimeImageId)") | Set-Content (Join-Path $envDir.FullName 'arena.env')
    @{workerImage=$Target.manifest.components.worker.image;workerSha=$Target.manifest.components.worker.sha;runtimeImageId=$Target.manifest.runtimeImageId} |
        ConvertTo-Json | Set-Content (Join-Path $stateDir.FullName 'evaluator.json')
    $state = @{current=$null;previous=$null;history=@();interrupted=$false;staged=$Target}
    $state | ConvertTo-Json -Depth 12 | Set-Content (Join-Path $stateDir.FullName 'releases.json')
    # Every OS, Docker, network and exposure boundary used by Start/Stop is replaced.
    @'
function Trace([string]$Line) { Add-Content -LiteralPath (Join-Path $script:DeploymentDirectory 'trace') -Value $Line }
function Assert-Administrator {}
function Enter-LifecycleLock {}
function Set-LifecycleState($State) { Trace $State }
function Ensure-TailscaleDaemon {}
function Disable-Funnel { Trace 'funnel-off' }
function Enable-Funnel { Trace 'funnel-on' }
$script:vmState = 'Running'
function Get-VM { [pscustomobject]@{Name='fixture';State=$script:vmState;AutomaticStartAction='Nothing'} }
function Stop-VM { param($Name,[switch]$Confirm) $script:vmState='Off'; Trace 'vm-stop' }
function Assert-WorkerMatchesVm { @{Endpoint=[uri]'https://fixture.invalid/evaluate'} }
function Test-TcpPort { $true }
function Test-DockerEngine { $true }
function Get-DockerEngineState { 'Ready' }
function Get-DockerPath { 'fixture' }
function Test-WorkerHealth { $true }
function Test-WorkerAuthenticated { $true }
function Ensure-Tailscale {}
function Get-PublicOrigin { 'https://fixture.invalid' }
function Test-ApplicationReadiness { Trace 'application-ready'; $true }
function Get-ComposeGatewayPort { '8080' }
function Test-WorkerFromCompose { Trace 'worker-authenticated'; $true }
function Test-ComposeHealthy { $true }
function Get-DevCraftStatus { @{State='STOPPED'; Rows=@()} }
function Invoke-BoundedCommand($FilePath,$Arguments) {
    if ($Arguments -contains 'config') { return @{ExitCode=0;Output='{"services":{"auth":{"restart":"no"},"arena":{"restart":"no"},"gateway":{"restart":"no"}}}'} }
    if ($Arguments -contains 'inspect') { return @{ExitCode=0;Output='cached'} }
    throw 'Unexpected native command'
}
function Invoke-Docker($Arguments) { Trace ($Arguments -join ' ') }
'@ | Add-Content (Join-Path $bin.FullName 'server-management.common.ps1')
    @'
function Get-ContainerImages {
    $result=@{}
    foreach ($name in $script:services) { $result[$name]='sha256:' + ('a' * 64) }
    return $result
}
function Get-AuthSigningIdentity { 'fixture-signer' }
function Read-DockerValue($Arguments) {
    if ($Arguments -contains '{{.Os}}/{{.Architecture}}') { return 'linux/amd64' }
    if ($Arguments -contains '{{json .Config.Labels}}') {
        $m=(Read-ReleaseState).staged.manifest
        foreach ($name in $script:services) {
            if ($Arguments[-1] -eq $m.components.$name.image) {
                return (@{'org.opencontainers.image.source'="https://github.com/$($m.components.$name.repository)";'org.opencontainers.image.revision'=$m.components.$name.sha} | ConvertTo-Json)
            }
        }
        throw 'Unknown image'
    }
    return ('sha256:' + ('a' * 64))
}
'@ | Add-Content (Join-Path $bin.FullName 'release.common.ps1')
    foreach ($name in @('start-server','stop-server','server-status')) {
        & (Join-Path $PSHOME 'powershell.exe') -NoProfile -ExecutionPolicy Bypass -File (Join-Path $bin.FullName "$name.ps1") -NoPause
        if ($LASTEXITCODE) { throw "Mocked $name entry point failed." }
    }
    $saved = Get-Content (Join-Path $stateDir.FullName 'releases.json') -Raw | ConvertFrom-Json
    if ($saved.current.release -ne $Target.release -or $saved.previous.release -ne 'local-bootstrap' -or $saved.staged) { throw 'Staged Start failed to migrate legacy images.' }
    $trace = @(Get-Content (Join-Path $fixture 'trace'))
    $exposure = [array]::IndexOf($trace,'funnel-on')
    if ($exposure -lt 1 -or $trace[$exposure-1] -ne 'worker-authenticated' -or @($trace -eq 'funnel-on').Count -ne 1) { throw 'Unexpected Funnel or readiness ordering.' }
    if (@($trace -match 'up -d --no-deps --force-recreate --no-build --pull never').Count -ne 3 -or
        @($trace -match 'image tag').Count -ne 3 -or $trace[-1] -ne 'STOPPED') { throw 'Unexpected bootstrap or stop operations.' }
    Write-Host 'PASS: real Start/Stop/Status entry points with mocked infrastructure, staged bootstrap, local rollback tags and gated exposure'
} finally { Remove-Item -LiteralPath $fixture -Recurse -Force }

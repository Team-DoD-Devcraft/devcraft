# Windows PowerShell 5.1, isolated state and Docker/Hyper-V/Funnel doubles.
$ErrorActionPreference = 'Stop'
. (Join-Path $PSScriptRoot 'server-management.common.ps1')
. (Join-Path $PSScriptRoot 'release.common.ps1')
. (Join-Path $PSScriptRoot 'release-operation.ps1')
function Assert($Condition,$Message) {
    if (!$Condition) { throw "FAIL: $Message" }
    Write-Host "PASS: $Message"
}
function Rejects($Action,$Pattern) {
    try { & $Action } catch { Assert ($_.Exception.Message -match $Pattern) "rejection: $Pattern ($($_.Exception.Message))"; return }
    throw "Expected rejection: $Pattern"
}
function Copy-Object($Value) { return ($Value | ConvertTo-Json -Depth 12 | ConvertFrom-Json) }
$dir = Join-Path ([IO.Path]::GetTempPath()) ('release-test-' + [guid]::NewGuid())
New-Item -ItemType Directory $dir | Out-Null
$script:DeploymentDirectory = $dir
try {
    $id = 'sha256:' + ('a' * 64)
    $second = 'sha256:' + ('b' * 64)
    $components = @{}
    foreach ($name in ($script:services + 'worker')) {
        $repo = switch ($name) { gateway {$script:centralRepo} auth {"$script:centralRepo-auth-backend"} default {$script:arenaRepo} }
        $components[$name] = @{repository=$repo;sha=('c' * 40);image="ghcr.io/$($repo.ToLowerInvariant())/$name@$id"}
    }
    $m = Copy-Object @{release='r1';created='2026-01-01T00:00:00Z';platform='linux/amd64';compatibility='devcraft-v1-backward-compatible';runtimeImageId=$id;components=$components}
    Assert-Manifest $m
    $state = Read-ReleaseState
    $old = Get-ReleaseTarget $m
    $actual = @{auth=$id;arena=$id;gateway=$id}
    $old.ids = [pscustomobject]$actual
    & {
        $toolsDir = New-Item -ItemType Directory (Join-Path $dir 'authoring/deployment/scripts') -Force
        $receipts = Join-Path $dir 'receipts'
        foreach ($file in 'collect-release-candidates.ps1','new-release.ps1','server-management.common.ps1','release.common.ps1') {
            Copy-Item (Join-Path $PSScriptRoot $file) $toolsDir.FullName
        }
        $nextSha = 'd' * 40
        $promotionSha = 'e' * 40
        $manifestPath = Join-Path $toolsDir.Parent.FullName 'approved-release.json'
        function git {
            $global:LASTEXITCODE = 0
            if ($args -contains 'get-url') { return 'https://github.com/Team-DoD-Devcraft/devcraft.git' }
            if ($args -contains 'rev-parse') { return $promotionSha }
            if ($args -contains 'ls-tree' -and (Test-Path $manifestPath)) { return 'deployment/approved-release.json' }
            if ($args -contains 'show') { return (Get-Content $manifestPath -Raw) }
        }
        function gh {
            $global:LASTEXITCODE = 0
            if ($args[0] -eq 'api') {
                if ((Test-Path $manifestPath) -and $args[1] -match 'auth-backend') { return $nextSha }
                if ((Test-Path $manifestPath) -and $args[1] -match '/devcraft/commits') { return $promotionSha }
                return $m.components.auth.sha
            }
            if ($args -contains 'list') { return '123' }
            if ($args -contains 'download') {
                $name = $args[[array]::IndexOf($args,'-n')+1].Substring(10)
                $record = Copy-Object $m.components.$name
                if (Test-Path $manifestPath) { $record.sha = $nextSha; $record.image = $record.image.Replace($id,$second) }
                @{$name=$record} | ConvertTo-Json | Set-Content (Join-Path $args[-1] "$name.json")
                return
            }
            throw 'Unexpected GitHub command'
        }
        & (Join-Path $toolsDir.FullName 'collect-release-candidates.ps1') $receipts
        & (Join-Path $toolsDir.FullName 'new-release.ps1') 'r1' $receipts $id
        $first = Get-Content $manifestPath -Raw | ConvertFrom-Json
        Assert-Manifest $first
        Assert ($first.components.worker.image -ceq $m.components.worker.image) 'first proposal assembled from four build receipts'
        $nextDir = Join-Path $dir 'next-receipts'
        & (Join-Path $toolsDir.FullName 'collect-release-candidates.ps1') $nextDir
        Assert ((@(Get-ChildItem $nextDir).Name -join ',') -ceq 'auth.json') 'automatic cross-repository collection ignores manifest-only gateway changes'
        & (Join-Path $toolsDir.FullName 'new-release.ps1') 'r2' $nextDir
        $next = Get-Content $manifestPath -Raw | ConvertFrom-Json
        Assert ($next.components.auth.sha -ceq $nextSha -and $next.components.arena.image -ceq $first.components.arena.image -and
            $next.components.worker.image -ceq $first.components.worker.image) 'promotion preserves unchanged services and independent worker revision'
    }
    Assert (@(Get-ChangedServices $state.current $old $actual).Count -eq 3) 'initial legacy migration includes three services'
    $state.current = $old
    Save-ReleaseState $state
    Assert (@(Get-ChangedServices $old $old $actual).Count -eq 0) 'no changes'
    foreach ($set in @('gateway','auth','arena','auth,arena','auth,arena,gateway')) {
        $proposal = Copy-Object $m
        foreach ($name in $set.Split(',')) { $proposal.components.$name.image = $proposal.components.$name.image.Replace($id,$second) }
        $target = Get-ReleaseTarget $proposal
        Assert ((@(Get-ChangedServices $old $target $actual) -join ',') -ceq $set) "selective update $set"
        Assert ((@(Get-ChangedServices $target $old $null) -join ',') -ceq $set) "rollback plan $set"
    }
    $actual.gateway = $second
    Assert ((@(Get-ChangedServices $old $old $actual) -join ',') -eq 'gateway') 'actual container drift'
    $actual.gateway = $id
    $bad = Copy-Object $m
    $bad.components.gateway.image += ':latest'
    Rejects { Assert-Manifest $bad } 'immutable'
    $bad = Copy-Object $m
    $bad | Add-Member NoteProperty token 'fixture'
    Rejects { Assert-Manifest $bad } 'fields'
    function Read-DotEnv { @{EVALUATOR_RUNTIME_DIGEST=$id} }
    function Get-DeploymentEnvFiles { @{Arena='fixture'} }
    @{workerImage=$m.components.worker.image;workerSha=$m.components.worker.sha;runtimeImageId=$id} | ConvertTo-Json | Set-Content (Join-Path $dir '.state/evaluator.json')
    Assert-EvaluatorCompatibility $m $old
    $bad = Copy-Object $m
    $bad.runtimeImageId = $second
    Rejects { Assert-EvaluatorCompatibility $bad $old } 'runtime pin'
    $bad = Copy-Object $m
    $bad.components.worker.image = $bad.components.worker.image.Replace($id,$second)
    Rejects { Assert-EvaluatorCompatibility $bad $old } 'Evaluator identity'
    $proposal = Copy-Object $m
    $proposal.release = 'r2'
    $proposal.components.gateway.image = $proposal.components.gateway.image.Replace($id,$second)
    $target = Get-ReleaseTarget $proposal
    & (Join-Path $PSScriptRoot 'test-release-lifecycle.ps1') -Target $target
    function Get-ApprovedRelease { $proposal }
    function Get-ContainerImages { $actual }
    function Test-DockerEngine { $false }
    function Get-DevCraftStatus { @{State='STOPPED'} }
    function Invoke-Docker { throw 'Unexpected Docker mutation' }
    Invoke-ReleaseOperation check
    Assert ($null -eq (Read-ReleaseState).staged) 'check leaves server and state untouched'
    Invoke-ReleaseOperation deploy
    Assert ((Read-ReleaseState).staged.release -eq 'r2') 'offline deploy stages without starting Docker'
    Invoke-ReleaseOperation rollback
    Assert ($null -eq (Read-ReleaseState).staged) 'cancel staged release'
    function Set-ServiceImages($Snapshot,$Names,$Attempted) {
        foreach ($name in $Names) { if ($null -ne $Attempted) { $Attempted.Add($name) } }
        $script:changes += "$($Snapshot.release)/$($Names -join ',')"
    }
    function Disable-Funnel { $script:public = $false }
    function Enable-Funnel { $script:public = $true }
    function Get-PublicOrigin { 'https://release-test.invalid' }
    function Get-AuthSigningIdentity { 'fixture-key' }
    function Get-ManagementConfiguration { @{StartTimeoutSeconds='180'} }
    function Get-ComposeGatewayPort { '8080' }
    function Confirm-InstalledImages { [pscustomobject]$actual }
    function Read-DockerValue { $id }
    function Prepare-ReleaseImages { throw 'pull failure' }
    $script:changes = @()
    $script:public = $true
    Rejects { Invoke-ReleaseTransaction $state $target $true } 'pull failure'
    Assert ($script:changes.Count -eq 0 -and $script:public -and !(Read-ReleaseState).interrupted) 'failed pull has no lifecycle side effects'
    function Prepare-ReleaseImages {}
    function Assert-ReleaseHealthy { if ($script:changes.Count -eq 1) { throw 'mock unhealthy' } }
    Rejects { Invoke-ReleaseTransaction $state $target $true } 'Restored and verified r1'
    Assert (($script:changes -join ',') -ceq 'r2/gateway,r1/gateway' -and (Read-ReleaseState).current.release -eq 'r1' -and $script:public) 'failed health restores only affected service'
    $script:changes = @()
    function Assert-ReleaseHealthy { if ($script:changes.Count) { throw 'mock unhealthy' } }
    Rejects { Invoke-ReleaseTransaction (Read-ReleaseState) $target $true } 'Restoration incomplete'
    Assert (!$script:public -and (Read-ReleaseState).interrupted) 'failed restoration leaves Funnel disabled and recovery journal intact'
    $state.interrupted = $false
    Save-ReleaseState $state
    function Assert-ReleaseHealthy {}
    Invoke-ReleaseTransaction $state $target $true
    $saved = Read-ReleaseState
    Assert ($saved.current.release -eq 'r2' -and $saved.previous.release -eq 'r1' -and $saved.history.Count -eq 1) 'successful transaction commits history and previous snapshot'
    # A different process must fail immediately while the lifecycle mutex is held.
    # A live user-managed Start/Stop process may already own the production mutex.
    # In that case skip only this contention fixture and leave the website alone.
    $testMutex = New-Object Threading.Mutex($false, 'Global\DevCraftManualLifecycle')
    $testMutexAvailable = $false
    try { $testMutexAvailable = $testMutex.WaitOne(0) } catch [Threading.AbandonedMutexException] { $testMutexAvailable = $true }
    if ($testMutexAvailable) {
        $testMutex.ReleaseMutex()
        $testMutex.Dispose()
        Enter-LifecycleLock
        try {
            $commonPath = (Join-Path $PSScriptRoot 'server-management.common.ps1').Replace("'","''")
            $cmd = ". '$commonPath'; " + 'try { Enter-LifecycleLock; exit 2 } catch { if ($_.Exception.Message -match "already in progress") { exit 0 }; exit 3 }'
            $encoded = [Convert]::ToBase64String([Text.Encoding]::Unicode.GetBytes($cmd))
            & (Join-Path $PSHOME 'powershell.exe') -NoProfile -EncodedCommand $encoded
            Assert ($LASTEXITCODE -eq 0) 'concurrent lifecycle and deployment rejected'
        } finally { $script:LifecycleMutex.ReleaseMutex(); $script:LifecycleMutex.Dispose() }
    } else {
        $testMutex.Dispose()
        Write-Host 'SKIP: concurrency fixture because a live DevCraft lifecycle process owns the mutex.'
    }
} finally { Remove-Item -LiteralPath $dir -Recurse -Force }

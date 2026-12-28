# Dot-source after server-management.common.ps1. State is private to this laptop.
$script:services = @('auth','arena','gateway')
$script:composeArgs = @('compose','--project-directory',$script:DeploymentDirectory,'-f',$script:ComposeFile)
$script:centralRepo = 'Team-DoD-Devcraft/devcraft'
$script:arenaRepo = "$script:centralRepo-debug-arena-backend"
$script:digestPattern = '^sha256:[0-9a-f]{64}$'

function Assert-Fields($Object, [string[]]$Names) {
    if ($null -eq $Object -or $Object -isnot [pscustomobject] -or
        (Compare-Object @($Object.PSObject.Properties.Name) $Names -CaseSensitive)) { throw 'Unexpected release manifest fields.' }
}

function Assert-Manifest($Manifest) {
    Assert-Fields $Manifest @('release','created','platform','compatibility','runtimeImageId','components')
    foreach ($key in @('release','created','platform','compatibility','runtimeImageId')) {
        if ($Manifest.$key -isnot [string]) { throw "Expected string for $key." }
    }
    if ($Manifest.release -eq 'local-bootstrap') { throw 'Reserved release identifier.' }
    if ($Manifest.release -cnotmatch '^[a-z0-9][a-z0-9.-]{0,79}$' -or $Manifest.created -cnotmatch '^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ$' -or
        $Manifest.platform -cne 'linux/amd64' -or $Manifest.compatibility -cne 'devcraft-v1-backward-compatible' -or
        $Manifest.runtimeImageId -cnotmatch $script:digestPattern) { throw 'Invalid release identity, platform, runtime pin or incompatible contract.' }
    $null = [datetime]::ParseExact($Manifest.created,'yyyy-MM-ddTHH:mm:ssZ',[cultureinfo]::InvariantCulture)
    Assert-Fields $Manifest.components ($script:services + 'worker')
    foreach ($name in ($script:services + 'worker')) {
        $item = $Manifest.components.$name
        Assert-Fields $item @('repository','sha','image')
        foreach ($key in @('repository','sha','image')) {
            if ($item.$key -isnot [string]) { throw "Invalid $key type for $name." }
        }
        $repo = switch ($name) { gateway { $script:centralRepo } auth { "$script:centralRepo-auth-backend" } default { $script:arenaRepo } }
        $prefix = [regex]::Escape("ghcr.io/$($repo.ToLowerInvariant())/$name@")
        if ($item.repository -cne $repo -or $item.sha -cnotmatch '^[0-9a-f]{40}$' -or
            $item.image -cnotmatch ("^" + $prefix + 'sha256:[0-9a-f]{64}$')) { throw "Invalid source or immutable reference for $name." }
    }
}

function Get-ApprovedRelease {
    $origin = git -C $script:WorkspaceDirectory remote get-url origin
    if ($LASTEXITCODE -ne 0 -or $origin -notin @("https://github.com/$script:centralRepo.git","git@github.com:$script:centralRepo.git","https://github.com/$script:centralRepo")) { throw 'Unexpected central Git remote.' }
    git -C $script:WorkspaceDirectory fetch --quiet --no-tags --no-write-fetch-head origin 'refs/heads/main:refs/remotes/origin/devcraft-approved-main'
    if ($LASTEXITCODE -ne 0) { throw 'Cannot fetch approved main branch.' }
    $path = 'deployment/approved-release.json'
    $entry = git -C $script:WorkspaceDirectory ls-tree --name-only refs/remotes/origin/devcraft-approved-main -- $path
    if ($LASTEXITCODE -ne 0) { throw 'Cannot inspect the approved release tree.' }
    if (!$entry) { return $null }
    $json = git -C $script:WorkspaceDirectory show "refs/remotes/origin/devcraft-approved-main:$path"
    if ($LASTEXITCODE -ne 0) { throw 'Cannot read approved manifest on central main.' }
    $m = ($json -join "`n") | ConvertFrom-Json
    Assert-Manifest $m
    return $m
}

function Read-ReleaseState {
    $path = Join-Path $script:DeploymentDirectory '.state\releases.json'
    if (Test-Path -LiteralPath $path) { return (Get-Content -LiteralPath $path -Raw | ConvertFrom-Json) }
    return [pscustomobject]@{current=$null; previous=$null; staged=$null; interrupted=$false; history=@()}
}

function Save-ReleaseState($State) {
    $path = Get-StatePath 'releases'
    $temp = $path + '.' + [guid]::NewGuid().ToString('N')
    [IO.File]::WriteAllText($temp, ($State | ConvertTo-Json -Depth 12))
    try {
        if ([IO.File]::Exists($path)) { [IO.File]::Replace($temp,$path,($path + '.bak')) }
        else { [IO.File]::Move($temp,$path) }
    } finally { if ([IO.File]::Exists($temp)) { [IO.File]::Delete($temp) } }
}

function Assert-EvaluatorCompatibility($Manifest, $Current) {
    if (!$Manifest -and $Current) { $Manifest = $Current.manifest }
    if (!$Manifest) { return } # Before registry bootstrap, the manual Start probes still apply.
    Assert-Manifest $Manifest
    $arena = Read-DotEnv (Get-DeploymentEnvFiles).Arena
    $receipt = Join-Path $script:DeploymentDirectory '.state\evaluator.json'
    if (!(Test-Path -LiteralPath $receipt)) { throw 'Missing evaluator operator verification. Follow the release bootstrap runbook.' }
    $verified = Get-Content -LiteralPath $receipt -Raw | ConvertFrom-Json
    if ($arena.EVALUATOR_RUNTIME_DIGEST -cne $Manifest.runtimeImageId -or $verified.runtimeImageId -cne $Manifest.runtimeImageId -or
        $verified.workerImage -cne $Manifest.components.worker.image -or $verified.workerSha -cne $Manifest.components.worker.sha) { throw 'Evaluator identity differs from verified installation or Arena runtime pin.' }
    if ($Current -and $Current.manifest -and ($Current.manifest.runtimeImageId -cne $Manifest.runtimeImageId -or
        $Current.manifest.components.worker.image -cne $Manifest.components.worker.image)) { throw 'Evaluator changes require a dedicated maintenance release. Windows deployment blocked.' }
}

function Get-ReleaseTarget($Manifest) {
    $refs = @{}
    foreach ($name in $script:services) { $refs[$name] = $Manifest.components.$name.image }
    return [pscustomobject]@{release=$Manifest.release; manifest=$Manifest; refs=[pscustomobject]$refs; ids=[pscustomobject]@{}}
}

function Select-ReleaseImages($Snapshot) {
    if (!$Snapshot) { return }
    $env:FRONTEND_IMAGE = $Snapshot.refs.gateway
    $env:AUTH_IMAGE = $Snapshot.refs.auth
    $env:ARENA_IMAGE = $Snapshot.refs.arena
}

function Read-DockerValue([string[]]$Arguments) {
    $result = Invoke-BoundedCommand (Get-DockerPath) $Arguments
    if ($result.ExitCode -ne 0) { throw "Docker inspection failed ($($Arguments[0])). Check desktop-linux." }
    return $result.Output.Trim()
}

function Get-ContainerImages {
    $actual = @{}
    foreach ($name in $script:services) {
        $container = Read-DockerValue ($script:composeArgs + @('ps','--all','--quiet',$name))
        if ($container) {
            $actual[$name] = Read-DockerValue @('inspect','--format','{{.Image}}',$container)
            if ($actual[$name] -cnotmatch $script:digestPattern) { throw "Ambiguous container identity for $name." }
        }
    }
    return $actual
}

function Get-ChangedServices($Current,$Target,$Actual) {
    foreach ($name in $script:services) {
        if ($Current -and $Current.manifest -and $Target.manifest -and
            $Current.refs.$name -ceq $Target.refs.$name -and
            $Current.manifest.components.$name.sha -cne $Target.manifest.components.$name.sha) {
            throw "Source revision conflict for unchanged $name digest."
        }
        if (!$Current -or $Current.refs.$name -cne $Target.refs.$name -or
            ($null -ne $Actual -and $Current.ids.$name -cne $Actual[$name])) { $name }
    }
}

function Initialize-LocalSnapshot($State,$Actual) {
    $refs = @{}
    foreach ($name in $script:services) {
        $id = $Actual[$name]
        if ($id -cnotmatch $script:digestPattern) { throw "Cannot preserve missing bootstrap image for $name." }
        $refs[$name] = "devcraft-rollback/${name}:$($id.Substring(7))"
        Invoke-Docker @('image','tag',$id,$refs[$name])
    }
    $State.current = [pscustomobject]@{release='local-bootstrap';manifest=$null;refs=[pscustomobject]$refs;ids=[pscustomobject]$Actual}
    $State.history = @($State.history) + @([pscustomobject]@{at=[datetime]::UtcNow.ToString('o');snapshot=$State.current})
    Save-ReleaseState $State
}

function Prepare-ReleaseImages($Target,$Names) {
    foreach ($name in $Names) {
        $ref = $Target.refs.$name
        if ($Target.manifest) {
            $cached = Invoke-BoundedCommand (Get-DockerPath) @('image','inspect','--format','{{.Id}}',$ref)
            if ($cached.ExitCode -ne 0) { Invoke-Docker @('pull','--platform','linux/amd64',$ref) }
            if ((Read-DockerValue @('image','inspect','--format','{{.Os}}/{{.Architecture}}',$ref)) -cne 'linux/amd64') { throw "Unexpected platform for $name." }
            $item = $Target.manifest.components.$name
            $labels = (Read-DockerValue @('image','inspect','--format','{{json .Config.Labels}}',$ref)) | ConvertFrom-Json
            if ($labels.'org.opencontainers.image.source' -cne "https://github.com/$($item.repository)" -or
                $labels.'org.opencontainers.image.revision' -cne $item.sha) { throw "Published source metadata mismatch for $name." }
        }
        $id = Read-DockerValue @('image','inspect','--format','{{.Id}}',$ref)
        $recorded = Get-ObjectProperty $Target.ids $name
        if ($id -cnotmatch $script:digestPattern -or ($recorded -and $recorded -cne $id) -or (!$Target.manifest -and !$recorded)) { throw "Invalid rollback or release image for $name." }
    }
}

function Assert-ReleaseHealthy {
    $config = Get-ManagementConfiguration
    $timeout = [int]$config.StartTimeoutSeconds
    Wait-Until { Test-ComposeHealthy $script:services } $timeout 'Compose service health'
    Wait-Until { Test-ApplicationReadiness $config.GatewayPort } $timeout 'gateway, Auth and Arena readiness'
    Wait-Until { Test-WorkerFromCompose } $timeout 'authenticated evaluator TLS connectivity'
}

function Get-AuthSigningIdentity {
    $port = (Get-ManagementConfiguration).GatewayPort
    foreach ($route in @('/api/auth/me','/api/v1/arena/auth/me')) {
        try { $null = Invoke-WebRequest -UseBasicParsing -Uri "http://127.0.0.1:$port$route" -TimeoutSec 10 }
        catch [Net.WebException] {
            if ($_.Exception.Response -and [int]$_.Exception.Response.StatusCode -eq 401) { continue }
            throw 'Cannot verify the protected identity endpoint.'
        }
        throw 'An identity endpoint accepted an anonymous request.'
    }
    $jwks = Invoke-RestMethod -Uri "http://127.0.0.1:$port/.well-known/jwks.json" -TimeoutSec 10
    $active = @($jwks.keys | Where-Object { $_.use -eq 'sig' -and $_.alg -eq 'RS256' -and $_.kty -eq 'RSA' })
    if ($active.Count -ne 1 -or !$active[0].kid -or !$active[0].n -or !$active[0].e) { throw 'Unexpected Auth signing identity.' }
    return ($active[0].kid,$active[0].n,$active[0].e -join '.')
}

function Set-ServiceImages($Snapshot,$Names,$Attempted) {
    Select-ReleaseImages $Snapshot
    foreach ($name in $Names) {
        if ($null -ne $Attempted) { $Attempted.Add($name) }
        Invoke-Docker ($script:composeArgs + @('up','-d','--no-deps','--force-recreate','--no-build','--pull','never',$name))
        Wait-Until { Test-ComposeHealthy @($name) } ([int](Get-ManagementConfiguration).StartTimeoutSeconds) "$name health"
    }
    if ($Names -contains 'auth' -and $Names -notcontains 'gateway') {
        Invoke-Docker ($script:composeArgs + @('exec','-T','gateway','nginx','-s','reload'))
    }
}

function Confirm-InstalledImages($Target) {
    $actual = Get-ContainerImages
    foreach ($name in $script:services) {
        $expected = Read-DockerValue @('image','inspect','--format','{{.Id}}',$Target.refs.$name)
        if ($actual[$name] -cne $expected) { throw "Container image verification failed for $name." }
    }
    return [pscustomobject]$actual
}

function Invoke-ReleaseTransaction($State,$Target,[bool]$Public,[string]$StartupOrigin = '') {
    Assert-EvaluatorCompatibility $Target.manifest $State.current
    $actual = Get-ContainerImages
    $changed = @(Get-ChangedServices $State.current $Target $actual)
    if (!$changed.Count -and $State.current.release -ceq $Target.release) {
        if ($StartupOrigin) {
            if ((Get-PublicOrigin) -cne $StartupOrigin) { throw 'Tailscale origin changed during Start.' }
            Enable-Funnel (Get-ManagementConfiguration).GatewayPort
        }
        if ($State.staged) { $State.staged = $null; Save-ReleaseState $State }
        return
    }
    Prepare-ReleaseImages $Target $changed
    Assert-ReleaseHealthy
    $signer = Get-AuthSigningIdentity
    $origin = Get-PublicOrigin
    if ($StartupOrigin -and $StartupOrigin -cne $origin) { throw 'Tailscale origin changed during Start.' }
    if (!$State.current) { Initialize-LocalSnapshot $State $actual }
    $old = $State.current
    foreach ($name in $changed) {
        if ((Read-DockerValue @('image','inspect','--format','{{.Id}}',$old.refs.$name)) -cne $old.ids.$name) { throw "Previous image unavailable for $name." }
    }
    $State.interrupted = $true
    Save-ReleaseState $State
    $attempted = New-Object 'System.Collections.Generic.List[string]'
    try {
        if ($Public) { Disable-Funnel }
        Set-ServiceImages $Target $changed $attempted
        Assert-ReleaseHealthy
        $Target.ids = Confirm-InstalledImages $Target
        if ((Get-AuthSigningIdentity) -cne $signer -or (Get-PublicOrigin) -cne $origin) { throw 'Auth signing identity or Tailscale origin changed.' }
        if ($Public -or $StartupOrigin) { Enable-Funnel (Get-ManagementConfiguration).GatewayPort }
        if ($old.release -cne $Target.release) { $State.previous = $old }
        $State.current = $Target
        $State.staged = $null
        $State.interrupted = $false
        $State.history = @($State.history) + @([pscustomobject]@{at=[datetime]::UtcNow.ToString('o');snapshot=$Target})
        Save-ReleaseState $State
    } catch {
        $failure = $_.Exception.Message
        $State = Read-ReleaseState
        try {
            Disable-Funnel
            Set-ServiceImages $old $attempted.ToArray()
            Assert-ReleaseHealthy
            $null = Confirm-InstalledImages $old
            if ((Get-AuthSigningIdentity) -cne $signer -or (Get-PublicOrigin) -cne $origin) { throw 'Rollback identity verification failed.' }
            if ($Public) { Enable-Funnel (Get-ManagementConfiguration).GatewayPort }
            $State.staged = $null
            $State.interrupted = $false
            Save-ReleaseState $State
        } catch {
            try { Disable-Funnel } catch { Invoke-Docker ($script:composeArgs + @('stop','gateway')) }
            throw "Update failed ($failure). Restoration incomplete. Use manual Start to recover the last verified release."
        }
        throw "Update failed ($failure). Restored and verified $($old.release)."
    }
}

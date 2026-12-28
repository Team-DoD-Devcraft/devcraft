# Called by the three desktop entry points while holding the global lifecycle mutex.
function Invoke-ReleaseOperation([string]$Operation) {
    $state = Read-ReleaseState
    $installed = if ($state.current) { $state.current.release } else { 'local images (unmanaged)' }
    Write-Host "Installed: $installed"
    if ($state.interrupted) { throw 'An interrupted transaction requires recovery. Use manual Start.' }
    if ($Operation -eq 'rollback') {
        if ($state.staged) {
            $state.staged = $null
            Save-ReleaseState $state
            Write-Host 'Cancelled staged release. Next Start uses the installed release.'
            return
        }
        if (!$state.previous) { throw 'No previous verified release is recorded.' }
        $target = $state.previous
    } else {
        $approved = Get-ApprovedRelease
        if (!$approved) {
            if ($Operation -eq 'check') { Write-Host 'Available: no approved release on central main.'; return }
            throw 'Publish a reviewed release manifest on central main first.'
        }
        $target = Get-ReleaseTarget $approved
        foreach ($snapshot in @($state.current,$state.previous,$state.staged) + @($state.history | ForEach-Object { $_.snapshot })) {
            if (!$snapshot -or $snapshot.release -cne $target.release) { continue }
            if (!(Test-SameManifest $snapshot.manifest $target.manifest)) { throw 'Release identifier reused with different contents.' }
        }
    }
    Write-Host "Target:    $($target.release)"
    if ($state.staged) { Write-Host "Staged:    $($state.staged.release)" }
    $actual = if (Test-DockerEngine) { Get-ContainerImages } else { $null }
    if ($null -eq $actual) { Write-Host 'Docker offline. Container drift will be checked at Start.' }
    $changed = @(Get-ChangedServices $state.current $target $actual)
    foreach ($name in $script:services) {
        $detail = if ($changed -contains $name) { 'change' } else { 'unchanged' }
        Write-Host ("{0,-10} {1}" -f $name,$detail)
    }
    if ($target.manifest -and $state.current -and $state.current.manifest) {
        foreach ($key in @('worker','runtime')) {
            $different = if ($key -eq 'worker') { $state.current.manifest.components.worker.image -cne $target.manifest.components.worker.image } else { $state.current.manifest.runtimeImageId -cne $target.manifest.runtimeImageId }
            Write-Host ("{0,-10} {1}" -f $key,$(if ($different) { 'change requires maintenance' } else { 'unchanged' }))
        }
    }
    Assert-EvaluatorCompatibility $target.manifest $state.current
    Write-Host 'Evaluator worker and runtime: operator-verified baseline retained'
    if ($Operation -eq 'check') { return }
    if (!$changed.Count -and $state.current.release -ceq $target.release) {
        if ($state.staged) { $state.staged = $null; Save-ReleaseState $state }
        return
    }
    $status = Get-DevCraftStatus
    if ($status.State -eq 'STOPPED') {
        if ($null -ne $actual) { Prepare-ReleaseImages $target $changed }
        $state.staged = $target
        Save-ReleaseState $state
        Write-Host 'Staged for next manual Start.'
    } elseif ($status.State -eq 'RUNNING') {
        Invoke-ReleaseTransaction $state $target $true
        Write-Host "Verified release $($target.release)."
    } else { throw "Server state is $($status.State). Restore a verified running or stopped state first." }
}

function Test-SameManifest($Left,$Right) {
    if (!$Left -or !$Right) { return $false }
    foreach ($key in @('release','created','platform','compatibility','runtimeImageId')) {
        if ($Left.$key -cne $Right.$key) { return $false }
    }
    foreach ($name in ($script:services + 'worker')) {
        foreach ($key in @('repository','sha','image')) {
            if ($Left.components.$name.$key -cne $Right.components.$name.$key) { return $false }
        }
    }
    return $true
}

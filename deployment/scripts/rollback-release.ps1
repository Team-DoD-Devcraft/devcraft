param([switch]$NoPause)
. (Join-Path $PSScriptRoot 'server-management.common.ps1')
. (Join-Path $PSScriptRoot 'release.common.ps1')
. (Join-Path $PSScriptRoot 'release-operation.ps1')
Assert-Administrator $PSCommandPath $(if ($NoPause) { @('-NoPause') } else { @() })
try {
    $ErrorActionPreference = 'Stop'
    Enter-LifecycleLock
    Invoke-ReleaseOperation 'rollback'
    $code = 0
} catch {
    Write-Result 'Release rollback' 'RED' $_.Exception.Message
    $code = 1
}
if (-not $NoPause) { Pause-ForDesktop }
exit $code

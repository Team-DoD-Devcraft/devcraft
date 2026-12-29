param([switch]$NoPause)
. (Join-Path $PSScriptRoot 'server-management.common.ps1')
Assert-Administrator $PSCommandPath $(if ($NoPause) { @('-NoPause') } else { @() })
Write-Host 'DevCraft server status' -ForegroundColor Cyan
try {
    $code = 0
    $result = Get-DevCraftStatus
    $color = switch ($result.State) { 'RUNNING' { 'Green' } 'STOPPED' { 'White' } 'STARTING' { 'Yellow' } 'DEGRADED' { 'Yellow' } default { 'Red' } }
    foreach ($row in $result.Rows) { Write-Host ('{0,-28} {1}' -f $row.Label, $row.Detail) }
    Write-Host "`nOVERALL: $($result.State)" -ForegroundColor $color
} catch { Write-Result 'OVERALL' 'FAILED' $_.Exception.Message; $code = 1 }
if (-not $NoPause) { Pause-ForDesktop }
exit $(if ($code -eq 1) { 1 } else { 0 })

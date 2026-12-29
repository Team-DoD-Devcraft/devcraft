param(
    [Parameter(Mandatory)][string]$Release,
    [Parameter(Mandatory)][string]$CandidateDirectory,
    [string]$RuntimeImageId
)
$ErrorActionPreference = 'Stop'
. (Join-Path $PSScriptRoot 'server-management.common.ps1')
. (Join-Path $PSScriptRoot 'release.common.ps1')
$path = Join-Path $script:DeploymentDirectory 'approved-release.json'
$parts = @{}
if (!(Test-Path -LiteralPath $CandidateDirectory -PathType Container)) { throw 'Candidate directory is missing.' }
$different = $false
if (Test-Path -LiteralPath $path) {
    $base = Get-Content -LiteralPath $path -Raw | ConvertFrom-Json
    Assert-Manifest $base
    if ($Release -ceq $base.release) { throw 'Choose a new release identifier.' }
    if ($RuntimeImageId -and $RuntimeImageId -cne $base.runtimeImageId) { throw 'Runtime change requires dedicated recertification.' }
    $RuntimeImageId = $base.runtimeImageId
    foreach ($name in ($script:services + 'worker')) { $parts[$name] = $base.components.$name }
}
foreach ($name in ($script:services + 'worker')) {
    # Arena builds also produce evaluator candidates. Keep the verified worker on subsequent promotions.
    if ($name -eq 'worker' -and $parts.ContainsKey('worker')) { continue }
    $file = Join-Path $CandidateDirectory "$name.json"
    if (!(Test-Path -LiteralPath $file)) { continue }
    $receipt = Get-Content -LiteralPath $file -Raw | ConvertFrom-Json
    Assert-Fields $receipt @($name)
    if (!$parts.ContainsKey($name) -or $parts[$name].image -cne $receipt.$name.image) { $different = $true }
    $parts[$name] = $receipt.$name
}
if (!$different) { throw 'No new candidate image references.' }
$manifest = [pscustomobject]@{release=$Release;created=[datetime]::UtcNow.ToString('yyyy-MM-ddTHH:mm:ssZ');platform='linux/amd64'
    compatibility='devcraft-v1-backward-compatible';runtimeImageId=$RuntimeImageId;components=[pscustomobject]$parts}
Assert-Manifest $manifest
[IO.File]::WriteAllText($path, ($manifest | ConvertTo-Json -Depth 5) + [Environment]::NewLine)
Write-Host "Release proposal written to $path. Submit it for review."

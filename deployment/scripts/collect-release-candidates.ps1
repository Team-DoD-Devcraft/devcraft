param([Parameter(Mandatory)][string]$CandidateDirectory)
$ErrorActionPreference = 'Stop'
. (Join-Path $PSScriptRoot 'server-management.common.ps1')
. (Join-Path $PSScriptRoot 'release.common.ps1')
function Invoke-GitHubCli([string[]]$Arguments) {
    $result = & gh @Arguments
    if ($LASTEXITCODE) { throw 'GitHub CLI failed. Check repository, workflow and artifact read access.' }
    return $result
}

# Author releases in a clean, current central clone. Never mix leftover receipts with new ones.
$approved = Get-ApprovedRelease
$head = git -C $script:WorkspaceDirectory rev-parse HEAD
$headStatus = $LASTEXITCODE
$upstream = git -C $script:WorkspaceDirectory rev-parse refs/remotes/origin/devcraft-approved-main
$upstreamStatus = $LASTEXITCODE
$workingTree = git -C $script:WorkspaceDirectory status --porcelain
$workingTreeStatus = $LASTEXITCODE
if ($headStatus -ne 0 -or $upstreamStatus -ne 0 -or $workingTreeStatus -ne 0 -or $head -cne $upstream -or $workingTree) {
    throw 'Start from a clean release-authoring checkout at current central main.'
}
if ((Test-Path -LiteralPath $CandidateDirectory) -and (Get-ChildItem -LiteralPath $CandidateDirectory -Force)) {
    throw 'Use an empty candidate directory outside the checkout.'
}
$downloads = @()
$missing = @()
foreach ($service in $script:services) {
    $repo = switch ($service) { gateway { $script:centralRepo } auth { "$script:centralRepo-auth-backend" } arena { $script:arenaRepo } }
    $workflow = if ($service -eq 'gateway') { 'frontend-ci.yml' } else { 'ci.yml' }
    $sha = Invoke-GitHubCli @('api',"repos/$repo/commits/main",'--jq','.sha')
    if ($sha -cnotmatch '^[0-9a-f]{40}$') { throw "Invalid GitHub source revision for $repo." }
    if ($approved) {
        $old = $approved.components.$service.sha
        if ($sha -ceq $old) { Write-Host "$service retains approved image."; continue }
        if ($service -eq 'gateway') {
            if ($sha -cne $upstream) { throw 'Central main advanced during release planning. Refresh the authoring checkout.' }
            git -C $script:WorkspaceDirectory diff --quiet $old $sha -- . ':(exclude)deployment/approved-release.json'
            if ($LASTEXITCODE -eq 0) { Write-Host 'Central change contains only the release manifest. Retaining gateway.'; continue }
            if ($LASTEXITCODE -ne 1) { throw 'Cannot compare gateway source trees. Use a full release-authoring clone.' }
        }
    }
    $runs = Invoke-GitHubCli @('run','list','-R',$repo,'--workflow',$workflow,'--commit',$sha,'--branch','main','--event','workflow_dispatch',
        '--status','success','--limit','1','--json','databaseId','--jq','.[0].databaseId // empty')
    if (!$runs) {
        $missing += "gh workflow run $workflow -R $repo --ref main"
        continue
    }
    $names = @($service)
    if (!$approved -and $service -eq 'arena') { $names += 'worker' }
    foreach ($name in $names) {
        $downloads += [pscustomobject]@{name=$name;repo=$repo;run=[string]$runs;sha=$sha}
    }
}
if ($missing.Count) {
    Write-Host 'Approve these candidate builds, wait for success, then rerun collection:'
    $missing | ForEach-Object { Write-Host $_ }
    throw 'Approved candidate builds are missing.'
}
if (!$downloads.Count) { Write-Host 'All application source trees already have approved images.'; return }
$folder = New-Item -ItemType Directory -Path $CandidateDirectory -Force
foreach ($item in $downloads) {
    Write-Host "Collecting $($item.name) from $($item.repo) run $($item.run), $($item.sha)"
    $null = Invoke-GitHubCli @('run','download',$item.run,'-R',$item.repo,'-n',"candidate-$($item.name)",'-D',$folder.FullName)
    $receipt = Get-Content -LiteralPath (Join-Path $folder.FullName ($item.name + '.json')) -Raw | ConvertFrom-Json
    Assert-Fields $receipt @($item.name)
    $entry = $receipt.($item.name)
    if ($entry.sha -cne $item.sha -or $entry.repository -cne $item.repo) { throw 'Candidate artifact differs from approved workflow source.' }
}

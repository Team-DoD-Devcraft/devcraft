param([switch]$NoPause)
. (Join-Path $PSScriptRoot 'server-management.common.ps1')
$desktop = [Environment]::GetFolderPath('Desktop')
if (-not (Test-Path -LiteralPath $desktop)) { throw "Desktop directory not found: $desktop" }
$shell = New-Object -ComObject WScript.Shell
$items = @(
    @{ Name = 'Start DevCraft Server'; Script = 'start-server.ps1'; Icon = 24 },
    @{ Name = 'Stop DevCraft Server'; Script = 'stop-server.ps1'; Icon = 132 },
    @{ Name = 'DevCraft Server Status'; Script = 'server-status.ps1'; Icon = 167 },
    @{ Name = 'Check DevCraft Updates'; Script = 'check-updates.ps1'; Icon = 22 },
    @{ Name = 'Deploy DevCraft Update'; Script = 'deploy-update.ps1'; Icon = 46 },
    @{ Name = 'Rollback DevCraft Release'; Script = 'rollback-release.ps1'; Icon = 238 }
)
foreach ($item in $items) {
    $shortcutPath = Join-Path $desktop ($item.Name + '.lnk')
    $shortcut = $shell.CreateShortcut($shortcutPath)
    $target = Join-Path $env:SystemRoot 'System32\WindowsPowerShell\v1.0\powershell.exe'
    $arguments = '-NoLogo -NoProfile -ExecutionPolicy Bypass -File "' + (Join-Path $PSScriptRoot $item.Script) + '"'
    if ((Test-Path -LiteralPath $shortcutPath) -and $shortcut.TargetPath -ieq $target -and
        $shortcut.Arguments -ieq $arguments) {
        Write-Host "Already installed: $($item.Name)"
        continue
    }
    $shortcut.TargetPath = $target
    $shortcut.Arguments = $arguments
    $shortcut.WorkingDirectory = $script:DeploymentDirectory
    $shortcut.IconLocation = "$env:SystemRoot\System32\SHELL32.dll,$($item.Icon)"
    $shortcut.Description = $item.Name
    $shortcut.Save()
    Write-Host "Created $shortcutPath" -ForegroundColor Green
}
Write-Host 'Shortcuts installed. They resolve the repository location from the current checkout.' -ForegroundColor Green
if (-not $NoPause) { Pause-ForDesktop }

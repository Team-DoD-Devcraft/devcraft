param(
    [switch]$ApplyHost,
    [switch]$SetArenaEndpoint,
    [switch]$NoPause
)

Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'
. (Join-Path $PSScriptRoot 'server-management.common.ps1')

$config = Get-ManagementConfiguration
$vmName = Get-Value $config 'EvaluatorVmName' 'DevCraft-Evaluator'
$switchName = Get-Value $config 'EvaluatorNetworkSwitch' 'DevCraft-Evaluator-Internal'
$adapterName = Get-Value $config 'EvaluatorNetworkAdapter' 'DevCraftEvaluatorInternal'
$networkCidr = Get-RequiredSetting $config 'EvaluatorNetworkCidr'
$hostIp = Get-RequiredSetting $config 'EvaluatorHostIp'
$workerIp = Get-RequiredSetting $config 'EvaluatorWorkerIp'
$workerPort = Get-Value $config 'EvaluatorWorkerPort' '5013'
$networkPrefix = [int](($networkCidr -split '/', 2)[1])

function Convert-IPv4ToUInt32([string]$Address) {
    $parsed = $null
    if (-not [Net.IPAddress]::TryParse($Address, [ref]$parsed) -or $parsed.AddressFamily -ne 'InterNetwork') {
        throw "Invalid IPv4 address: $Address"
    }
    $bytes = $parsed.GetAddressBytes()
    return [uint64]($bytes[0] * 16777216 + $bytes[1] * 65536 + $bytes[2] * 256 + $bytes[3])
}

function Get-CidrBounds([string]$Cidr) {
    $parts = $Cidr -split '/', 2
    if ($parts.Count -ne 2) { throw "Invalid CIDR: $Cidr" }
    $prefix = [int]$parts[1]
    if ($prefix -lt 1 -or $prefix -gt 31) { throw "Unsupported CIDR prefix: $Cidr" }
    $ip = Convert-IPv4ToUInt32 $parts[0]
    $allBits = [uint64]4294967295
    $mask = $allBits - ($allBits -shr $prefix)
    $network = $ip -band $mask
    return @{ Start = $network; End = $network + ($allBits - $mask); Prefix = $prefix }
}

function Test-CidrOverlap([hashtable]$Left, [hashtable]$Right) {
    return $Left.Start -le $Right.End -and $Right.Start -le $Left.End
}

function Get-UsedNetworkCidrs([string]$EvaluatorInterfaceAlias, [string]$EvaluatorCidr) {
    $used = @()
    foreach ($route in @(Get-NetRoute -AddressFamily IPv4 -ErrorAction SilentlyContinue)) {
        if ([string]$route.DestinationPrefix -notmatch '^\d+\.\d+\.\d+\.\d+/\d+$') { continue }
        if ([string]$route.DestinationPrefix -eq $EvaluatorCidr -and [string]$route.InterfaceAlias -ieq $EvaluatorInterfaceAlias -and [string]$route.NextHop -eq '0.0.0.0') { continue }
        $routePrefix = [int]($route.DestinationPrefix -split '/', 2)[1]
        # Default/VPN catch-all routes do not reserve a subnet; the internal
        # switch's connected /24 will be more specific and take precedence.
        if ($routePrefix -le 1 -or $routePrefix -eq 32) { continue }
        $used += [string]$route.DestinationPrefix
    }
    try {
        $docker = Get-DockerPath
        $names = @(& $docker network ls --format '{{.Name}}' 2>$null)
        foreach ($name in $names) {
            $rows = @(& $docker network inspect $name --format '{{range .IPAM.Config}}{{.Subnet}}{{printf "\n"}}{{end}}' 2>$null)
            foreach ($row in $rows) { if ($row -match '^\d+\.\d+\.\d+\.\d+/\d+$') { $used += $row.Trim() } }
        }
    } catch { }
    return @($used | Select-Object -Unique)
}

function Set-DotEnvValue([string]$Path, [string]$Name, [string]$Value) {
    if (-not (Test-Path -LiteralPath $Path -PathType Leaf)) { throw "Missing deployment environment: $Path" }
    $lines = @(Get-Content -LiteralPath $Path)
    $found = $false
    for ($index = 0; $index -lt $lines.Count; $index++) {
        if ($lines[$index] -match ('^' + [regex]::Escape($Name) + '=')) {
            $lines[$index] = "$Name=$Value"
            $found = $true
        }
    }
    if (-not $found) { $lines += "$Name=$Value" }
    Set-Content -LiteralPath $Path -Value $lines -Encoding UTF8 -ErrorAction Stop
}

function Get-GuestNetplan([string]$MacAddress) {
    @"
# Run inside Ubuntu as root. This interface is an isolated host<->guest path;
# leave the existing Default Switch interface unchanged for internet access.
cat >/etc/netplan/60-devcraft-evaluator-internal.yaml <<'EOF'
network:
  version: 2
  ethernets:
    dc-evaluator:
      match:
        macaddress: $MacAddress
      set-name: dc-evaluator
      dhcp4: false
      addresses:
        - $workerIp/24
      optional: true
EOF
chmod 600 /etc/netplan/60-devcraft-evaluator-internal.yaml
netplan generate
netplan apply

# Allow only the Windows internal-switch address to reach the worker TLS port.
ufw allow from $hostIp to any port $workerPort proto tcp comment 'DevCraft evaluator from Windows host'
ufw reload
"@
}

try {
    $bounds = Get-CidrBounds $networkCidr
    if (-not (Test-PrivateIpv4 $hostIp) -or -not (Test-PrivateIpv4 $workerIp)) { throw 'Evaluator host and worker addresses must be private IPv4 addresses.' }
    if ($networkPrefix -ne 24) { throw 'EvaluatorNetworkCidr must use a /24 for the generated Ubuntu netplan.' }
    if ($hostIp -eq $workerIp) { throw 'Evaluator host and worker addresses must be distinct.' }
    foreach ($address in @($hostIp, $workerIp)) {
        $addressValue = Convert-IPv4ToUInt32 $address
        if ($addressValue -le $bounds.Start -or $addressValue -ge $bounds.End) { throw "$address is a network or broadcast address in $networkCidr." }
    }
    $used = @(Get-UsedNetworkCidrs "vEthernet ($switchName)" $networkCidr)
    $conflicts = @($used | Where-Object { Test-CidrOverlap $bounds (Get-CidrBounds $_) })
    if ($conflicts.Count -gt 0) {
        throw "Configured evaluator network $networkCidr overlaps: $($conflicts -join ', '). Choose a new unused private /24 before applying."
    }
    if ($ApplyHost) {
        $elevationArgs = @('-ApplyHost')
        if ($SetArenaEndpoint) { $elevationArgs += '-SetArenaEndpoint' }
        if ($NoPause) { $elevationArgs += '-NoPause' }
        Assert-Administrator $PSCommandPath $elevationArgs
        $switch = Get-VMSwitch -Name $switchName -ErrorAction SilentlyContinue
        if (-not $switch) {
            New-VMSwitch -Name $switchName -SwitchType Internal | Out-Null
        }
        $hostAlias = "vEthernet ($switchName)"
        $hostAddress = Get-NetIPAddress -InterfaceAlias $hostAlias -AddressFamily IPv4 -ErrorAction SilentlyContinue |
            Where-Object { $_.IPAddress -eq $hostIp }
        if (-not $hostAddress) {
            New-NetIPAddress -InterfaceAlias $hostAlias -IPAddress $hostIp -PrefixLength 24 -AddressFamily IPv4 -ErrorAction Stop | Out-Null
        }
        $vmAdapter = Get-VMNetworkAdapter -VMName $vmName -Name $adapterName -ErrorAction SilentlyContinue
        if (-not $vmAdapter) {
            Add-VMNetworkAdapter -VMName $vmName -SwitchName $switchName -Name $adapterName | Out-Null
            $vmAdapter = Get-VMNetworkAdapter -VMName $vmName -Name $adapterName -ErrorAction Stop
        } elseif ([string]$vmAdapter.SwitchName -ne $switchName) {
            Connect-VMNetworkAdapter -VMName $vmName -Name $adapterName -SwitchName $switchName
            $vmAdapter = Get-VMNetworkAdapter -VMName $vmName -Name $adapterName -ErrorAction Stop
        }
        Write-Result 'Evaluator switch' 'GREEN' "$switchName ($networkCidr)"
        Write-Result 'Windows host IP' 'GREEN' $hostIp
        Write-Result 'Evaluator adapter' 'GREEN' "$adapterName / $($vmAdapter.MacAddress)"
        Write-Host "`nRun the following inside Ubuntu on the evaluator VM:`n" -ForegroundColor Yellow
        Write-Host (Get-GuestNetplan (([string]$vmAdapter.MacAddress).ToLowerInvariant()))
    } else {
        Write-Host "Selected unused evaluator network: $networkCidr" -ForegroundColor Green
        Write-Host "Windows host IP: $hostIp; evaluator VM IP: $workerIp; worker port: $workerPort" -ForegroundColor Green
        Write-Host 'Use -ApplyHost from elevated Windows PowerShell 5.1 to create the switch and VM NIC.' -ForegroundColor Yellow
    }
    if ($SetArenaEndpoint) {
        $arenaPath = (Get-DeploymentEnvFiles).Arena
        Set-DotEnvValue $arenaPath 'EVALUATOR_WORKER_URL' "https://${workerIp}:${workerPort}/evaluate"
        Write-Result 'Arena worker URL' 'GREEN' "Updated to https://${workerIp}:${workerPort}/evaluate"
    }
} catch {
    Write-Result 'Evaluator network' 'RED' $_.Exception.Message
    if (-not $NoPause) { Pause-ForDesktop }
    exit 1
}
if (-not $NoPause) { Pause-ForDesktop }
exit 0

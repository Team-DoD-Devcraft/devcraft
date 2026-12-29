Set-StrictMode -Version Latest

$script:ScriptsDirectory = Split-Path -Parent $PSScriptRoot
$script:DeploymentDirectory = Split-Path -Parent $PSScriptRoot
$script:WorkspaceDirectory = Split-Path -Parent $script:DeploymentDirectory
$script:ComposeFile = Join-Path $script:DeploymentDirectory 'compose.yaml'
$env:DOCKER_CONTEXT = 'desktop-linux'
$script:LocalDotEnv = Join-Path $script:DeploymentDirectory '.env'
$script:ManagementEnv = Join-Path $script:DeploymentDirectory 'env\server-management.env'

function Read-DotEnv([string]$Path) {
    $values = @{}
    if (-not (Test-Path -LiteralPath $Path)) { return $values }
    foreach ($line in Get-Content -LiteralPath $Path) {
        if ([string]::IsNullOrWhiteSpace($line) -or $line.TrimStart().StartsWith('#')) { continue }
        $pair = $line -split '=', 2
        if ($pair.Count -ne 2) { continue }
        $key = $pair[0].Trim()
        $value = $pair[1].Trim()
        if ($value.Length -ge 2 -and (($value.StartsWith("'") -and $value.EndsWith("'")) -or ($value.StartsWith('"') -and $value.EndsWith('"')))) {
            $value = $value.Substring(1, $value.Length - 2)
        }
        $values[$key] = $value
    }
    return $values
}
function Get-ManagementConfiguration {
    $config = @{
        EvaluatorVmName = 'DevCraft-Evaluator'
        WorkerHealthPath = '/health'
        StartTimeoutSeconds = '180'
        StopTimeoutSeconds = '90'
        StopDockerDesktopWhenIdle = 'false'
        EvaluatorNetworkSwitch = 'DevCraft-Evaluator-Internal'
        EvaluatorNetworkAdapter = 'DevCraftEvaluatorInternal'
        EvaluatorNetworkCidr = ''
        EvaluatorHostIp = ''
        EvaluatorWorkerIp = ''
        EvaluatorAdapterMac = ''
        EvaluatorWorkerPort = '5013'
    }
    foreach ($pair in (Read-DotEnv $script:ManagementEnv).GetEnumerator()) {
        $name = $pair.Key -replace '_', ''
        $matching = @($config.Keys | Where-Object { $_ -ieq $name })
        if ($matching.Count -eq 1) { $config[$matching[0]] = $pair.Value }
        else { throw "Unknown server-management setting: $($pair.Key)" }
    }
    return $config
}

function Get-Value([hashtable]$Map, [string]$Name, [string]$Default = '') {
    if ($Map.ContainsKey($Name) -and -not [string]::IsNullOrWhiteSpace([string]$Map[$Name])) { return [string]$Map[$Name] }
    return $Default
}

function Get-TailscalePath {
    $command = Get-Command tailscale.exe -ErrorAction SilentlyContinue
    if ($command) { return $command.Source }
    $candidate = Join-Path ${env:ProgramFiles} 'Tailscale\tailscale.exe'
    if (Test-Path -LiteralPath $candidate) { return $candidate }
    throw 'Tailscale CLI was not found. Install or repair Tailscale, then retry.'
}

function Get-DockerDesktopPath {
    $candidates = @()
    $installRoots = @(
        'HKCU:\Software\Docker Inc.\Docker',
        'HKCU:\Software\Docker Inc.\Docker Desktop',
        'HKLM:\Software\Docker Inc.\Docker',
        'HKLM:\Software\Docker Inc.\Docker Desktop',
        'HKLM:\Software\WOW6432Node\Docker Inc.\Docker'
    )
    foreach ($root in $installRoots) {
        try {
            $installLocation = [string](Get-ItemProperty -Path $root -Name InstallLocation -ErrorAction Stop).InstallLocation
            if ($installLocation) { $candidates += (Join-Path $installLocation 'Docker Desktop.exe') }
        } catch { }
    }
    $programFiles = [Environment]::GetFolderPath('ProgramFiles')
    $localAppData = [Environment]::GetFolderPath('LocalApplicationData')
    $candidates += @(
        (Join-Path $programFiles 'Docker\Docker\Docker Desktop.exe'),
        (Join-Path $localAppData 'Programs\Docker\Docker\Docker Desktop.exe'),
        (Join-Path $localAppData 'Programs\DockerDesktop\Docker Desktop.exe')
    )
    foreach ($candidate in ($candidates | Select-Object -Unique)) {
        if (Test-Path -LiteralPath $candidate -PathType Leaf) { return $candidate }
    }
    return $null
}

function Get-DockerPath {
    $command = Get-Command docker.exe -ErrorAction SilentlyContinue
    if ($command -and (Test-Path -LiteralPath $command.Source -PathType Leaf)) { return $command.Source }
    $candidates = @(
        (Join-Path ([Environment]::GetFolderPath('ProgramFiles')) 'Docker\Docker\resources\bin\docker.exe'),
        (Join-Path ([Environment]::GetFolderPath('LocalApplicationData')) 'Programs\Docker\Docker\resources\bin\docker.exe'),
        (Join-Path ([Environment]::GetFolderPath('LocalApplicationData')) 'Programs\DockerDesktop\resources\bin\docker.exe'),
        (Join-Path ${env:ProgramData} 'DockerDesktop\version-bin\docker.exe')
    )
    foreach ($candidate in ($candidates | Select-Object -Unique)) {
        if (Test-Path -LiteralPath $candidate -PathType Leaf) { return $candidate }
    }
    throw 'Docker CLI was not found. Docker Desktop may be installed, but its CLI is not available.'
}

function Test-DockerEngine {
    return (Get-DockerEngineState) -eq 'Ready'
}

function Get-DockerEngineState {
    try {
        $docker = Get-DockerPath
        $result = Invoke-BoundedCommand $docker @('info', '--format', '{{.ServerVersion}}')
        if ($result.ExitCode -eq 0) { return 'Ready' }
        if ($result.ExitCode -eq -1) { return 'Unknown' }
        if ([string]$result.Error -match '(?i)cannot connect|is the docker daemon running|docker daemon') { return 'Offline' }
        return 'Unknown'
    } catch { return 'Unknown' }
}

function Invoke-ElevatedSelf([string]$ScriptPath, [string[]]$Arguments) {
    $argumentList = @('-NoLogo', '-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', ('"' + $ScriptPath + '"'))
    foreach ($argument in $Arguments) { $argumentList += ('"' + ($argument -replace '"', '\"') + '"') }
    $process = Start-Process -FilePath 'powershell.exe' -Verb RunAs -ArgumentList $argumentList -Wait -PassThru
    exit $process.ExitCode
}

function Assert-Administrator([string]$ScriptPath, [string[]]$Arguments) {
    $identity = [Security.Principal.WindowsIdentity]::GetCurrent()
    $principal = New-Object Security.Principal.WindowsPrincipal($identity)
    if (-not $principal.IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)) {
        Invoke-ElevatedSelf $ScriptPath $Arguments
    }
}

function Write-Result([string]$Label, [string]$State, [string]$Detail = '') {
    $color = switch ($State) { 'GREEN' { 'Green' } 'YELLOW' { 'Yellow' } 'RED' { 'Red' } default { 'White' } }
    Write-Host (('{0,-28} {1,-7} {2}' -f $Label, $State, $Detail)) -ForegroundColor $color
}

function Wait-Until([scriptblock]$Condition, [int]$TimeoutSeconds, [string]$Description) {
    $deadline = (Get-Date).AddSeconds($TimeoutSeconds)
    do {
        try { if (& $Condition) { return } } catch { }
        if ((Get-Date) -ge $deadline) { break }
        Start-Sleep -Seconds 2
    } while ((Get-Date) -lt $deadline)
    throw "Timed out waiting for $Description."
}

function Invoke-Docker([string[]]$Arguments) {
    $docker = Get-DockerPath
    $result = Invoke-BoundedCommand $docker $Arguments '' ([int](Get-Value (Get-ManagementConfiguration) 'StartTimeoutSeconds' '180'))
    if ($result.ExitCode -ne 0) { throw 'Docker command failed or timed out. Check Docker Desktop and Compose service health.' }
}

function Invoke-BoundedCommand([string]$FilePath, [string[]]$Arguments, [string]$StandardInput = '', [int]$TimeoutSeconds = 10) {
    $quoted = foreach ($argument in $Arguments) {
        '"' + [regex]::Replace([regex]::Replace($argument, '(\\*)"', '$1$1\"'), '(\\+)$', '$1$1') + '"'
    }
    $info = New-Object Diagnostics.ProcessStartInfo
    $info.FileName = $FilePath
    $info.Arguments = $quoted -join ' '
    $info.UseShellExecute = $false
    $info.CreateNoWindow = $true
    $info.RedirectStandardOutput = $true
    $info.RedirectStandardError = $true
    $info.RedirectStandardInput = $true
    $process = New-Object Diagnostics.Process
    $process.StartInfo = $info
    try {
        $null = $process.Start()
        $output = $process.StandardOutput.ReadToEndAsync()
        $errors = $process.StandardError.ReadToEndAsync()
        if ($StandardInput) { $process.StandardInput.Write($StandardInput) }
        $process.StandardInput.Close()
        if (-not $process.WaitForExit($TimeoutSeconds * 1000)) {
            $process.Kill()
            return @{ ExitCode = -1; Output = '' }
        }
        # Do not surface stderr to callers except for bounded classification of known engine states.
        return @{ ExitCode = $process.ExitCode; Output = $output.GetAwaiter().GetResult(); Error = $errors.GetAwaiter().GetResult() }
    } finally { $process.Dispose() }
}

function Get-ComposeVariable([string]$Name, [string]$Default = '') {
    $values = Read-DotEnv $script:LocalDotEnv
    return Get-Value $values $Name $Default
}

function Get-DeploymentEnvFiles {
    $authName = Get-ComposeVariable 'AUTH_ENV_FILE' './env/auth.env'
    $arenaName = Get-ComposeVariable 'ARENA_ENV_FILE' './env/arena.env'
    $authPath = if ([IO.Path]::IsPathRooted($authName)) { $authName } else { Join-Path $script:DeploymentDirectory $authName }
    $arenaPath = if ([IO.Path]::IsPathRooted($arenaName)) { $arenaName } else { Join-Path $script:DeploymentDirectory $arenaName }
    return @{ Auth = $authPath; Arena = $arenaPath }
}

function Get-SecretPath([string]$Name) {
    $secretsDir = Get-ComposeVariable 'SECRETS_DIR' './secrets'
    $root = if ([IO.Path]::IsPathRooted($secretsDir)) { $secretsDir } else { Join-Path $script:DeploymentDirectory $secretsDir }
    return [IO.Path]::GetFullPath((Join-Path $root $Name))
}

function Get-TailscaleStatus {
    $path = Get-TailscalePath
    $result = Invoke-BoundedCommand $path @('status', '--json')
    if ($result.ExitCode -ne 0 -or [string]::IsNullOrWhiteSpace($result.Output)) { throw 'Tailscale is not responding.' }
    return $result.Output | ConvertFrom-Json
}

function Get-PublicOrigin {
    $status = Get-TailscaleStatus
    if ((Get-ObjectProperty $status 'BackendState') -ne 'Running') { throw 'Tailscale is initializing or offline.' }
    $dnsName = [string](Get-ObjectProperty (Get-ObjectProperty $status 'Self') 'DNSName')
    if ([string]::IsNullOrWhiteSpace($dnsName)) { throw 'Tailscale hostname is initializing (Self.DNSName unavailable).' }
    return 'https://' + $dnsName.TrimEnd('.')
}

function Ensure-Tailscale([int]$TimeoutSeconds) {
    $status = $null
    try { $status = Get-TailscaleStatus } catch { }
    if ($status -and (Get-ObjectProperty $status 'BackendState') -eq 'Running') { return $status }
    Ensure-TailscaleDaemon $TimeoutSeconds
    Wait-Until { (Get-ObjectProperty (Get-TailscaleStatus) 'BackendState') -eq 'Running' } $TimeoutSeconds 'Tailscale connection (check login if NeedsLogin)'
    return Get-TailscaleStatus
}

function Ensure-TailscaleDaemon([int]$TimeoutSeconds) {
    $service = Get-Service -Name 'Tailscale' -ErrorAction Stop
    if ($service.Status -ne 'Running') { Start-Service -Name $service.Name }
    Wait-Until { $null = Get-TailscaleStatus; $true } $TimeoutSeconds 'Tailscale daemon initialization'
}

function Test-PrivateIpv4([string]$Address) {
    $parsed = $null
    if (-not [Net.IPAddress]::TryParse($Address, [ref]$parsed) -or $parsed.AddressFamily -ne 'InterNetwork') { return $false }
    $bytes = $parsed.GetAddressBytes()
    return ($bytes[0] -eq 10) -or
        ($bytes[0] -eq 172 -and $bytes[1] -ge 16 -and $bytes[1] -le 31) -or
        ($bytes[0] -eq 192 -and $bytes[1] -eq 168)
}

function Get-WorkerEndpoint([hashtable]$ArenaEnv) {
    $raw = Get-Value $ArenaEnv 'EVALUATOR_WORKER_URL'
    if ([string]::IsNullOrWhiteSpace($raw)) { throw 'EVALUATOR_WORKER_URL is missing from the active Arena environment.' }
    try { return [Uri]$raw } catch { throw 'EVALUATOR_WORKER_URL is invalid.' }
}

function Assert-WorkerMatchesVm([string]$VmName, [hashtable]$ArenaEnv) {
    $endpoint = Get-WorkerEndpoint $ArenaEnv
    $config = Get-ManagementConfiguration
    $workerIp = Get-RequiredSetting $config 'EvaluatorWorkerIp'
    if (-not $endpoint.IsAbsoluteUri -or $endpoint.Scheme -ne 'https' -or $endpoint.AbsolutePath -ne '/evaluate' -or
        $endpoint.Query -or $endpoint.Fragment -or $endpoint.UserInfo -or
        $endpoint.DnsSafeHost -ne $workerIp -or $endpoint.Port -ne [int](Get-RequiredSetting $config 'EvaluatorWorkerPort')) {
        throw 'Arena HTTPS /evaluate endpoint must match the configured static evaluator address and port.'
    }
    $switchName = Get-RequiredSetting $config 'EvaluatorNetworkSwitch'
    $switch = Get-VMSwitch -Name $switchName -ErrorAction Stop
    if ([string]$switch.SwitchType -ne 'Internal') { throw 'Evaluator switch must be Internal.' }
    $adapter = Get-VMNetworkAdapter -VMName $VmName -Name (Get-RequiredSetting $config 'EvaluatorNetworkAdapter') -ErrorAction Stop
    $expectedMac = (Get-RequiredSetting $config 'EvaluatorAdapterMac') -replace '[^0-9A-Fa-f]', ''
    if ($expectedMac.Length -ne 12 -or ([string]$adapter.MacAddress -replace '[^0-9A-Fa-f]', '') -ine $expectedMac -or
        [string]$adapter.SwitchName -ne $switchName) { throw 'Evaluator adapter switch or MAC does not match runtime configuration.' }
    $cidr = Get-RequiredSetting $config 'EvaluatorNetworkCidr'
    $hostIp = Get-RequiredSetting $config 'EvaluatorHostIp'
    $prefix = [int](($cidr -split '/')[1])
    if (-not (Test-PrivateIpv4 $workerIp) -or -not (Test-PrivateIpv4 $hostIp) -or $workerIp -eq $hostIp -or
        -not (Test-AddressInCidr $workerIp $cidr) -or -not (Test-AddressInCidr $hostIp $cidr)) {
        throw 'Evaluator host and worker must be distinct private addresses in the configured subnet.'
    }
    $addresses = @(Get-NetIPAddress -InterfaceAlias "vEthernet ($switchName)" -AddressFamily IPv4 -ErrorAction Stop |
        Where-Object { $_.IPAddress -eq $hostIp -and $_.PrefixLength -eq $prefix -and $_.AddressState -eq 'Preferred' })
    if ($addresses.Count -ne 1) { throw 'Dedicated internal interface does not have the configured preferred host address/prefix.' }
    $interfaceIndex = $addresses[0].InterfaceIndex
    $routes = @(Get-NetRoute -InterfaceIndex $interfaceIndex -AddressFamily IPv4 -ErrorAction Stop |
        Where-Object { $_.DestinationPrefix -eq $cidr -and $_.NextHop -eq '0.0.0.0' })
    if ($routes.Count -eq 0) { throw 'Dedicated evaluator subnet has no connected route.' }
    $selected = @(Find-NetRoute -RemoteIPAddress $workerIp -ErrorAction Stop)
    $selectedAddresses = @($selected | Where-Object { (Get-ObjectProperty $_ 'IPAddress') -eq $hostIp -and
        (Get-ObjectProperty $_ 'InterfaceIndex') -eq $interfaceIndex })
    if ($selectedAddresses.Count -eq 0) { throw 'Selected evaluator route does not use the dedicated host interface/address.' }
    # Guest IP reporting and neighbor caches are intentionally not endpoint sources.
    return @{ Endpoint = $endpoint; Ips = @($workerIp); InterfaceIndex = $interfaceIndex }
}

function Get-ObjectProperty($Object, [string]$Name, $Default = $null) {
    if ($null -eq $Object) { return $Default }
    $property = $Object.PSObject.Properties[$Name]
    if ($null -eq $property) { return $Default }
    return $property.Value
}

function Get-RequiredSetting([hashtable]$Config, [string]$Name) {
    $value = Get-Value $Config $Name
    if (-not $value) { throw "Missing runtime server-management setting: $Name" }
    return $value
}

function Test-AddressInCidr([string]$Address, [string]$Cidr) {
    $parts = $Cidr -split '/', 2
    if ($parts.Count -ne 2) { throw 'Invalid evaluator subnet CIDR.' }
    $prefix = [int]$parts[1]
    if ($prefix -lt 1 -or $prefix -gt 30) { throw 'Invalid evaluator subnet prefix.' }
    $network = [Net.IPAddress]::Parse($parts[0]).GetAddressBytes()
    $bytes = [Net.IPAddress]::Parse($Address).GetAddressBytes()
    if ($network.Length -ne 4 -or $bytes.Length -ne 4) { return $false }
    $hostBits = 0
    for ($i = 0; $i -lt 4; $i++) {
        $bits = [Math]::Min(8, [Math]::Max(0, $prefix - 8 * $i))
        $mask = 256 - [Math]::Pow(2, 8 - $bits)
        if (($network[$i] -band $mask) -ne ($bytes[$i] -band $mask) -or ($network[$i] -band (255 - $mask)) -ne 0) { return $false }
        $hostBits = $hostBits * 256 + ($bytes[$i] -band (255 - $mask))
    }
    return $hostBits -gt 0 -and $hostBits -lt ([Math]::Pow(2, 32 - $prefix) - 1)
}

function Test-TcpPort([string]$Address, [int]$Port) {
    $client = New-Object Net.Sockets.TcpClient
    try {
        $pending = $client.BeginConnect($Address, $Port, $null, $null)
        if (-not $pending.AsyncWaitHandle.WaitOne(2000)) { return $false }
        $client.EndConnect($pending)
        return $true
    } catch { return $false } finally { $client.Dispose() }
}

function Test-WorkerHealth([Uri]$Endpoint, [string]$CaPath, [string]$HealthPath) {
    $healthUri = '{0}://{1}:{2}{3}' -f $Endpoint.Scheme, $Endpoint.DnsSafeHost, $Endpoint.Port, $HealthPath
    if ($Endpoint.Scheme -eq 'https' -and -not (Test-Path -LiteralPath $CaPath -PathType Leaf)) { return $false }
    if (Get-Command curl.exe -ErrorAction SilentlyContinue) {
        if ($Endpoint.Scheme -eq 'https') { & curl.exe --ssl-revoke-best-effort --fail --silent --show-error --cacert $CaPath --max-time 10 $healthUri *> $null }
        else { & curl.exe --ssl-revoke-best-effort --fail --silent --show-error --max-time 10 $healthUri *> $null }
        return $LASTEXITCODE -eq 0
    }
    if ($Endpoint.Scheme -eq 'https') { return $false }
    try { return (Invoke-WebRequest -Uri $healthUri -UseBasicParsing -TimeoutSec 10).StatusCode -eq 200 } catch { return $false }
}

function Test-WorkerAuthenticated([Uri]$Endpoint, [string]$CaPath) {
    $secretPath = Get-SecretPath 'evaluator-worker-shared-secret.txt'
    if (-not (Test-Path -LiteralPath $secretPath)) { return $false }
    $secret = (Get-Content -LiteralPath $secretPath -Raw).Trim()
    if ($secret.Length -lt 32) { return $false }
    if ($Endpoint.Scheme -eq 'https' -and -not (Test-Path -LiteralPath $CaPath -PathType Leaf)) { return $false }
    $body = '{}'
    $timestamp = [DateTimeOffset]::UtcNow.ToUnixTimeMilliseconds().ToString()
    $nonce = [Guid]::NewGuid().ToString('N')
    $hmac = New-Object System.Security.Cryptography.HMACSHA256
    $hmac.Key = [Text.Encoding]::UTF8.GetBytes($secret)
    $material = [Text.Encoding]::UTF8.GetBytes("$timestamp.$nonce.$body")
    $signature = ([BitConverter]::ToString($hmac.ComputeHash($material))).Replace('-', '').ToLowerInvariant()
    $uri = '{0}://{1}:{2}/evaluate' -f $Endpoint.Scheme, $Endpoint.DnsSafeHost, $Endpoint.Port
    if (Get-Command curl.exe -ErrorAction SilentlyContinue) {
        $curlArgs = @('--ssl-revoke-best-effort', '--silent', '--show-error', '--output', 'NUL', '--write-out', '%{http_code}', '--max-time', '10', '-X', 'POST', '-H', 'Content-Type: application/json', '-H', "X-DevCraft-Worker-Timestamp: $timestamp", '-H', "X-DevCraft-Worker-Nonce: $nonce", '-H', "X-DevCraft-Worker-Signature: $signature", '--data-binary', $body, $uri)
        if (Test-Path -LiteralPath $CaPath) { $curlArgs = @('--cacert', $CaPath) + $curlArgs }
        $code = ((& curl.exe @curlArgs) -join '').Trim()
        return $LASTEXITCODE -eq 0 -and $code -eq '400'
    }
    return $false
}

function Test-Gateway([string]$Port) {
    try { return (Invoke-WebRequest -Uri ("http://127.0.0.1:{0}/health" -f $Port) -UseBasicParsing -TimeoutSec 10).StatusCode -eq 200 } catch { return $false }
}

function Test-ApplicationReadiness([string]$Port) {
    if (-not (Test-Gateway $Port)) { return $false }
    foreach ($path in @('/api/auth/ready', '/api/health/ready')) {
        try {
            if ((Invoke-WebRequest -Uri ("http://127.0.0.1:{0}{1}" -f $Port, $path) -UseBasicParsing -TimeoutSec 10).StatusCode -ne 200) { return $false }
        } catch { return $false }
    }
    return $true
}

function Test-WorkerFromCompose {
    $docker = Get-DockerPath
    $nodeProbe = @'
const fs = require('fs');
const crypto = require('crypto');
const https = require('https');
const url = new URL(process.env.EVALUATOR_WORKER_URL);
const secret = fs.readFileSync(process.env.EVALUATOR_WORKER_SHARED_SECRET_FILE, 'utf8').trim();
const ca = fs.readFileSync('/run/secrets/auth_ca');
const body = '{}';
const timestamp = Date.now().toString();
const nonce = crypto.randomBytes(16).toString('hex');
const signature = crypto.createHmac('sha256', secret).update(`${timestamp}.${nonce}.${body}`).digest('hex');
const request = https.request({ hostname: url.hostname, port: url.port, path: '/evaluate', method: 'POST', ca,
  headers: { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(body),
    'X-DevCraft-Worker-Timestamp': timestamp, 'X-DevCraft-Worker-Nonce': nonce, 'X-DevCraft-Worker-Signature': signature } }, response => {
      process.exit(response.statusCode === 400 ? 0 : 1);
    });
request.on('error', () => process.exit(1));
request.setTimeout(10000, () => { request.destroy(); process.exit(1); });
request.end(body);
'@
    $result = Invoke-BoundedCommand $docker @('compose', '--project-directory', $script:DeploymentDirectory, '-f', $script:ComposeFile, 'exec', '-T', 'arena', 'node', '-') $nodeProbe 15
    return $result.ExitCode -eq 0
}

function Test-ComposeHealthy([string[]]$Services) {
    $docker = Get-DockerPath
    foreach ($service in $Services) {
        $query = Invoke-BoundedCommand $docker @('compose', '--project-directory', $script:DeploymentDirectory, '-f', $script:ComposeFile, 'ps', '-q', $service)
        if ($query.ExitCode -ne 0) { return $false }
        $container = $query.Output.Trim()
        if ([string]::IsNullOrWhiteSpace($container)) { return $false }
        $query = Invoke-BoundedCommand $docker @('inspect', '--format', '{{if .State.Health}}{{.State.Health.Status}}{{else}}{{.State.Status}}{{end}}', $container)
        if ($query.ExitCode -ne 0) { return $false }
        $health = $query.Output.Trim()
        if ($health -ne 'healthy') { return $false }
    }
    return $true
}

function Get-FunnelStatusText {
    $path = Get-TailscalePath
    $result = Invoke-BoundedCommand $path @('funnel', 'status')
    if ($result.ExitCode -ne 0) { throw 'Tailscale Funnel status is unavailable.' }
    return $result.Output
}

function Disable-Funnel {
    $session = Read-ManagementState 'funnel'
    $process = Get-ManagedProcess $session
    if ($process) { Stop-Process -Id $process.Id -Force -ErrorAction Stop }
    Remove-Item -LiteralPath (Get-StatePath 'funnel') -Force -ErrorAction SilentlyContinue
    $path = Get-TailscalePath
    $result = Invoke-BoundedCommand $path @('funnel', 'reset')
    if ($result.ExitCode -ne 0) { throw 'Could not disable Tailscale Funnel.' }
    if ((Get-FunnelStatusText) -match 'Funnel on') { throw 'Tailscale Funnel still reports enabled.' }
}

function Enable-Funnel([string]$Port) {
    $path = Get-TailscalePath
    if ($Port -notmatch '^\d+$' -or [int]$Port -lt 1 -or [int]$Port -gt 65535) { throw 'Invalid gateway port.' }
    # Foreground sessions disappear when this process exits or Windows restarts.
    # --bg would persist exposure across a reboot, bypassing Start's checks.
    $log = Join-Path (Split-Path (Get-StatePath 'funnel')) 'funnel-output.log'
    $errorLog = Join-Path (Split-Path (Get-StatePath 'funnel')) 'funnel-error.log'
    $process = Start-Process -FilePath $path -ArgumentList @('funnel', '--yes', $Port) -WindowStyle Hidden -PassThru -RedirectStandardOutput $log -RedirectStandardError $errorLog
    try {
        Write-ManagementState 'funnel' @{ ProcessId = $process.Id; Started = $process.StartTime.ToUniversalTime().ToString('o'); Executable = $path }
        Wait-Until { Test-ManagedFunnel } 30 'foreground Tailscale Funnel activation'
    } catch {
        if (-not $process.HasExited) { $process.Kill() }
        throw
    }
}

function Get-StatePath([string]$Name) {
    $directory = Join-Path $script:DeploymentDirectory '.state'
    if (-not (Test-Path -LiteralPath $directory)) { New-Item -ItemType Directory -Path $directory -Force | Out-Null }
    return Join-Path $directory ($Name + '.json')
}

function Write-ManagementState([string]$Name, [hashtable]$Value) {
    $path = Get-StatePath $Name
    $temporary = $path + '.' + $PID + '.tmp'
    $Value | ConvertTo-Json | Set-Content -LiteralPath $temporary -Encoding UTF8
    Move-Item -LiteralPath $temporary -Destination $path -Force
}

function Read-ManagementState([string]$Name) {
    try { return Get-Content -LiteralPath (Get-StatePath $Name) -Raw -ErrorAction Stop | ConvertFrom-Json } catch { return $null }
}

function Get-ManagedProcess($State) {
    try {
        $processId = Get-ObjectProperty $State 'ProcessId' 0
        if ([int]$processId -le 0) { return $null }
        $process = Get-Process -Id $processId -ErrorAction Stop
        if ($process.StartTime.ToUniversalTime().ToString('o') -ne (Get-ObjectProperty $State 'Started')) { return $null }
        $executable = Get-ObjectProperty $State 'Executable'
        if ($executable -and $process.Path -ine $executable) { return $null }
        return $process
    } catch { return $null }
}

function Test-ManagedFunnel {
    if (-not (Get-ManagedProcess (Read-ManagementState 'funnel'))) { return $false }
    $log = Join-Path (Split-Path (Get-StatePath 'funnel')) 'funnel-output.log'
    $content = Get-Content -LiteralPath $log -Raw -ErrorAction SilentlyContinue
    return $null -ne $content -and $content -match 'Available on the internet|Funnel on'
}

function Set-LifecycleState([string]$State) {
    $process = Get-Process -Id $PID
    Write-ManagementState 'lifecycle' @{ State = $State; ProcessId = $PID; Started = $process.StartTime.ToUniversalTime().ToString('o'); Boot = (Get-CimInstance Win32_OperatingSystem).LastBootUpTime.ToUniversalTime().ToString('o') }
}

function Enter-LifecycleLock {
    $script:LifecycleMutex = New-Object Threading.Mutex($false, 'Global\DevCraftManualLifecycle')
    $acquired = $false
    try { $acquired = $script:LifecycleMutex.WaitOne(0) } catch [Threading.AbandonedMutexException] { $acquired = $true }
    if (-not $acquired) { throw 'Another DevCraft lifecycle or release operation is already in progress.' }
}

function Wait-DockerEngine([int]$TimeoutSeconds) {
    Wait-Until { Test-DockerEngine } $TimeoutSeconds 'Docker Engine (desktop-linux)'
}

function Pause-ForDesktop {
    if ($script:LifecycleMutex) {
        try { $script:LifecycleMutex.ReleaseMutex() } catch { }
        $script:LifecycleMutex.Dispose()
        $script:LifecycleMutex = $null
    }
    if ($Host.Name -match 'ConsoleHost') { Read-Host 'Press Enter to close this window' | Out-Null }
}

function Get-ComposeGatewayPort {
    $docker = Get-DockerPath
    $result = Invoke-BoundedCommand $docker @('compose', '--project-directory', $script:DeploymentDirectory, '-f', $script:ComposeFile, 'config', '--format', 'json')
    if ($result.ExitCode -ne 0) { throw 'Compose configuration inspection failed.' }
    $compose = $result.Output | ConvertFrom-Json
    $ports = @(Get-ObjectProperty (Get-ObjectProperty (Get-ObjectProperty $compose 'services') 'gateway') 'ports')
    $published = @($ports | ForEach-Object { $value = Get-ObjectProperty $_ 'published'; if ($null -ne $value) { [int]$value } })
    if ($published.Count -ne 1 -or $published[0] -lt 1 -or $published[0] -gt 65535) { throw 'Compose gateway must publish exactly one valid host port.' }
    return [string]$published[0]
}

function Get-DevCraftStatus {
    $config = Get-ManagementConfiguration
    $rows = New-Object 'System.Collections.Generic.List[object]'
    $vmState = 'Unknown'
    try { $vmState = [string](Get-VM -Name (Get-Value $config 'EvaluatorVmName') -ErrorAction Stop).State } catch { }
    $rows.Add(@{ Label = 'Evaluator VM'; Detail = $vmState })
    $engine = Test-DockerEngine
    $rows.Add(@{ Label = 'Docker Engine'; Detail = $(if ($engine) { 'Ready' } else { 'Unavailable/offline' }) })
    $health = @()
    foreach ($name in @('gateway', 'auth', 'arena')) {
        $value = 'unavailable'
        if ($engine) {
            try {
                $docker = Get-DockerPath
                $query = Invoke-BoundedCommand $docker @('compose', '--project-directory', $script:DeploymentDirectory, '-f', $script:ComposeFile, 'ps', '-a', '-q', $name)
                if ($query.ExitCode -ne 0) { throw 'Compose inspection failed.' }
                $container = $query.Output.Trim()
                if (-not $container) { $value = 'stopped' }
                else {
                    $query = Invoke-BoundedCommand $docker @('inspect', '--format', '{{if .State.Running}}{{if .State.Health}}{{.State.Health.Status}}{{else}}running{{end}}{{else}}{{.State.Status}}{{end}}', $container)
                    $value = if ($query.ExitCode -eq 0) { $query.Output.Trim() } else { 'unavailable' }
                }
            } catch { $value = 'unavailable' }
        }
        $health += $value
        $rows.Add(@{ Label = "Compose $name"; Detail = $value })
    }
    $tailscaleReady = $false
    try {
        $ts = Get-TailscaleStatus
        $backend = [string](Get-ObjectProperty $ts 'BackendState' 'Unknown')
        $dns = [string](Get-ObjectProperty (Get-ObjectProperty $ts 'Self') 'DNSName')
        $tailscaleReady = $backend -eq 'Running' -and -not [string]::IsNullOrWhiteSpace($dns)
        $detail = if ($tailscaleReady) { 'Connected: https://' + $dns.TrimEnd('.') } elseif ($backend -in @('NoState', 'Starting', 'Running')) { "Initializing ($backend; hostname unavailable)" } else { "Offline ($backend)" }
        $rows.Add(@{ Label = 'Tailscale'; Detail = $detail })
    } catch { $rows.Add(@{ Label = 'Tailscale'; Detail = 'Offline/unavailable' }) }
    $funnel = Test-ManagedFunnel
    $persistentFunnel = $false
    try {
        $persistentFunnel = (Get-FunnelStatusText) -match 'Funnel on'
        $rows.Add(@{ Label = 'Tailscale Funnel'; Detail = $(if ($funnel) { 'Managed foreground session enabled' } elseif ($persistentFunnel) { 'Unmanaged/public configuration detected; run Stop' } else { 'Disabled' }) })
    } catch { $rows.Add(@{ Label = 'Tailscale Funnel'; Detail = $(if ($funnel) { 'Managed session present; daemon unavailable' } else { 'Offline; configuration unavailable' }) }) }
    $workerReady = $false
    $applicationReady = $false
    $containerProbe = $false
    if ($vmState -eq 'Running') {
        try {
            $arenaEnv = Read-DotEnv (Get-DeploymentEnvFiles).Arena
            $worker = Assert-WorkerMatchesVm (Get-Value $config 'EvaluatorVmName') $arenaEnv
            $caPath = Get-SecretPath 'auth-ca.pem'
            $workerReady = (Test-WorkerHealth $worker.Endpoint $caPath (Get-Value $config 'WorkerHealthPath')) -and (Test-WorkerAuthenticated $worker.Endpoint $caPath)
            $rows.Add(@{ Label = 'Evaluator worker'; Detail = $(if ($workerReady) { 'Static endpoint verified; TLS and HMAC ready' } else { 'TLS health or authentication unavailable' }) })
        } catch { $rows.Add(@{ Label = 'Evaluator worker'; Detail = $_.Exception.Message }) }
    } else { $rows.Add(@{ Label = 'Evaluator worker'; Detail = 'Offline (VM not running)' }) }
    if ($engine -and @($health | Where-Object { $_ -ne 'healthy' }).Count -eq 0) {
        $applicationReady = Test-ApplicationReadiness (Get-ComposeGatewayPort)
        $containerProbe = Test-WorkerFromCompose
    }
    $rows.Add(@{ Label = 'Application readiness'; Detail = $(if ($applicationReady) { 'Ready' } else { 'Offline/not ready' }) })
    $rows.Add(@{ Label = 'Arena to worker'; Detail = $(if ($containerProbe) { 'Authenticated HTTPS verified' } else { 'Offline/not verified' }) })
    $lifecycle = Read-ManagementState 'lifecycle'
    $boot = (Get-CimInstance Win32_OperatingSystem).LastBootUpTime.ToUniversalTime().ToString('o')
    $sameBoot = (Get-ObjectProperty $lifecycle 'Boot') -eq $boot
    $lastState = if ($sameBoot) { Get-ObjectProperty $lifecycle 'State' } else { '' }
    $allStopped = $vmState -in @('Off', 'Saved') -and (-not $engine -or @($health | Where-Object { $_ -notin @('stopped', 'exited', 'created') }).Count -eq 0)
    $state = 'DEGRADED'
    if ($lastState -eq 'STARTING' -and (Get-ManagedProcess $lifecycle)) { $state = 'STARTING' }
    elseif ($lastState -eq 'FAILED' -or $lastState -eq 'STARTING') { $state = 'FAILED' }
    elseif ($allStopped -and -not $funnel -and -not $persistentFunnel) { $state = 'STOPPED' }
    elseif ($vmState -eq 'Running' -and $engine -and $workerReady -and $applicationReady -and $containerProbe -and $tailscaleReady -and $funnel) { $state = 'RUNNING' }
    elseif ($vmState -in @('Starting', 'Restoring', 'Resuming') -or $health -contains 'starting') { $state = 'STARTING' }
    return @{ State = $state; Rows = $rows.ToArray() }
}

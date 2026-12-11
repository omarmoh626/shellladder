# ShellLadder preflight for Windows 10/11. READ-ONLY: it changes nothing.
# Run:  powershell -ExecutionPolicy Bypass -File scripts\preflight.ps1
# STATUS: written on Linux and NOT YET RUN on Windows. Treat its first run as a test of the script itself.
$ErrorActionPreference = 'Continue'
$fail = 0; $warn = 0
function Ok($m)   { Write-Host "  OK    $m" -ForegroundColor Green }
function Warn($m) { Write-Host "  WARN  $m" -ForegroundColor Yellow; $script:warn++ }
function Bad($m)  { Write-Host "  FAIL  $m" -ForegroundColor Red;    $script:fail++ }
$port = 8470
if (Test-Path "$PSScriptRoot\..\.env") {
  $line = Select-String -Path "$PSScriptRoot\..\.env" -Pattern '^LADDER_PORT=(\d+)' | Select-Object -First 1
  if ($line) { $port = [int]$line.Matches[0].Groups[1].Value }
}

Write-Host "`nWindows"
try {
  $os = Get-CimInstance Win32_OperatingSystem
  $cv = Get-ItemProperty 'HKLM:\SOFTWARE\Microsoft\Windows NT\CurrentVersion'
  $ed = $cv.EditionID; $disp = $cv.DisplayVersion; $build = [int]$cv.CurrentBuild
  Write-Host "  $($os.Caption)  edition=$ed  version=$disp  build=$build  arch=$($os.OSArchitecture)"
  if ($os.OSArchitecture -notmatch '64') { Bad "64-bit Windows is required" } else { Ok "64-bit Windows" }
  if ($build -lt 19044) { Warn "Build $build is older than 19044 (Windows 10 21H2). Docker Desktop may refuse to install. Check the current requirements: https://docs.docker.com/desktop/setup/install/windows-install/" } else { Ok "Windows build $build" }
  if ($ed -match 'Home|Core') { Ok "Windows Home: use the WSL 2 backend of Docker Desktop (Hyper-V backend is not available on Home)" }
} catch { Warn "Could not read Windows version: $($_.Exception.Message)" }

Write-Host "`nVirtualization and WSL"
try {
  $cpu = Get-CimInstance Win32_Processor | Select-Object -First 1
  if ($cpu.VirtualizationFirmwareEnabled) { Ok "Virtualization is enabled in firmware" } else { Warn "Firmware virtualization reports disabled (or hidden by a hypervisor). If Docker fails to start, enable it in BIOS/UEFI." }
} catch { Warn "Could not query virtualization: $($_.Exception.Message)" }
$wsl = Get-Command wsl.exe -ErrorAction SilentlyContinue
if ($wsl) {
  $v = (& wsl.exe --status 2>&1 | Out-String) -replace "`0",''
  Write-Host ("  " + ($v.Trim() -replace "`r?`n","`n  "))
  Ok "wsl.exe is present"
} else { Warn "wsl.exe not found. Docker Desktop's WSL 2 backend needs WSL." }

Write-Host "`nDocker"
$docker = Get-Command docker -ErrorAction SilentlyContinue
if (-not $docker) { Bad "docker.exe not found. Install Docker Desktop, then reopen this window." }
else {
  Ok "docker CLI: $(& docker --version)"
  $info = & docker info --format '{{.ServerVersion}}|{{.OSType}}|{{.MemTotal}}|{{.NCPU}}|{{.CgroupVersion}}' 2>$null
  if ($LASTEXITCODE -ne 0 -or -not $info) { Bad "Docker engine is not answering. Start Docker Desktop and wait for 'Engine running'." }
  else {
    $p = $info -split '\|'
    if ($p[1] -ne 'linux') { Bad "Docker is in '$($p[1])' container mode. Switch to Linux containers (Docker Desktop tray menu)." } else { Ok "Linux containers, engine $($p[0]), cgroup v$($p[4])" }
    $memGB = [math]::Round([double]$p[2]/1GB,1)
    if ($memGB -lt 2) { Bad "Docker has only $memGB GB of memory. ShellLadder needs about 2 GB free." } else { Ok "Docker memory: $memGB GB, CPUs: $($p[3])" }
  }
  $comp = & docker compose version --short 2>$null
  if ($LASTEXITCODE -eq 0) { Ok "docker compose $comp" } else { Bad "docker compose plugin not found" }
}

Write-Host "`nMachine resources"
$ram = [math]::Round((Get-CimInstance Win32_ComputerSystem).TotalPhysicalMemory/1GB,1)
if ($ram -lt 8) { Warn "RAM is $ram GB. 8 GB or more is comfortable with Docker Desktop." } else { Ok "RAM: $ram GB" }
$drive = (Get-Item $PSScriptRoot).PSDrive
$free = [math]::Round($drive.Free/1GB,1)
if ($free -lt 10) { Bad "Only $free GB free on $($drive.Name):. Images and volumes need about 5 GB." } else { Ok "Free disk on $($drive.Name): $free GB" }

Write-Host "`nLocalhost port $port"
$used = Get-NetTCPConnection -LocalPort $port -State Listen -ErrorAction SilentlyContinue
if ($used) { $proc = Get-Process -Id $used[0].OwningProcess -ErrorAction SilentlyContinue; Bad "Port $port is already in use by $($proc.ProcessName). If that is ShellLadder itself, fine. Otherwise set LADDER_PORT in .env." }
else { Ok "Port $port is free" }

Write-Host "`nTool versions on this PC (the lab uses its own Linux tools inside the container)"
foreach ($t in 'git','node','curl.exe') { $c = Get-Command $t -ErrorAction SilentlyContinue; if ($c) { Write-Host "  $t -> $($c.Source)" } else { Write-Host "  $t -> not installed (not required)" } }

Write-Host "`nSummary: $fail failure(s), $warn warning(s)"
if ($fail -gt 0) { exit 1 } else { exit 0 }

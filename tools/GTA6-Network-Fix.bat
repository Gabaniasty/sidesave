@echo off
title GTA 6 Unlocks - PC Fix
rem ============================================================================
rem  GTA 6 Unlocks - PC Fix  (one file, nothing else needed)
rem  Right-click this file and choose "Run as administrator".
rem  It checks and fixes the known causes of problems with GTA 6 Unlocks:
rem    - "Can't transfer data" (NW-102265-6) / "can't find your console"
rem    - "GarlicSaves can't be reached" / no sign-in code
rem  across your network, firewall, Windows services, clock and connection.
rem  It NEVER touches your game saves. Open source: github.com/Gabaniasty/sidesave
rem ============================================================================

rem --- make sure we are running as administrator (self-elevate if not) --------
net session >nul 2>&1
if %errorlevel% neq 0 (
  echo Asking Windows for administrator permission...
  powershell -NoProfile -ExecutionPolicy Bypass -Command "Start-Process -FilePath '%~f0' -Verb RunAs" >nul 2>&1
  exit /b
)

rem --- run the PowerShell checklist embedded at the bottom of this same file ---
powershell -NoProfile -ExecutionPolicy Bypass -Command "$r=Get-Content -LiteralPath '%~f0' -Raw; $b='#'+'PSBODY'; $m=[regex]::Match($r,'(?s)'+$b+'(.*?)'+$b); Invoke-Expression $m.Groups[1].Value"
exit /b

#PSBODY
$ErrorActionPreference = 'SilentlyContinue'
try { $Host.UI.RawUI.WindowTitle = 'GTA 6 Unlocks - PC Fix' } catch {}

function Head($t){ Write-Host ''; Write-Host $t -ForegroundColor Green }
function OK($t){    Write-Host '  [ OK  ] ' -ForegroundColor Green  -NoNewline; Write-Host $t -ForegroundColor Gray }
function Fixed($t){ Write-Host '  [FIXED] ' -ForegroundColor Cyan   -NoNewline; Write-Host $t -ForegroundColor White }
function Warn($t){  Write-Host '  [CHECK] ' -ForegroundColor Yellow -NoNewline; Write-Host $t -ForegroundColor Gray }

$global:changed = @(); $global:notes = @()

function Svc($name, $label) {
  $s = Get-Service -Name $name -ErrorAction SilentlyContinue
  if (-not $s) { Warn "$label ($name) not found on this PC."; return }
  try {
    if ($s.StartType -eq 'Disabled') { Set-Service -Name $name -StartupType Manual -ErrorAction SilentlyContinue }
    if ($s.Status -ne 'Running') { Start-Service -Name $name -ErrorAction Stop; Fixed "$label started."; $global:changed += "$label service started" }
    else { OK "$label already running." }
  } catch { Warn "$label could not start: $($_.Exception.Message)" }
}

Clear-Host
Write-Host '==================================================================' -ForegroundColor Green
Write-Host '   GTA 6 Unlocks  -  PC Fix' -ForegroundColor Green
Write-Host '   Checks and fixes everything on your PC the app needs:' -ForegroundColor DarkGray
Write-Host '   network, firewall, services, clock and the GarlicSaves connection.' -ForegroundColor DarkGray
Write-Host '   It never touches your saves. A backup stays on your PC either way.' -ForegroundColor DarkGray
Write-Host '==================================================================' -ForegroundColor Green

# ---- 1. IPv6 ----
Head 'Step 1 of 8  -  IPv6  (some routers need it for the PS5 transfer)'
$adapters = @(Get-NetAdapter -Physical | Where-Object Status -eq 'Up')
if (-not $adapters) {
  Warn 'No connected network adapter. Connect this PC to your network and run again.'
  $global:notes += 'This PC was not connected to any network.'
} else {
  foreach ($a in $adapters) {
    $bind = Get-NetAdapterBinding -Name $a.Name -ComponentID ms_tcpip6
    if ($bind -and -not $bind.Enabled) {
      Enable-NetAdapterBinding -Name $a.Name -ComponentID ms_tcpip6
      Fixed "IPv6 turned on for '$($a.Name)'."
      $global:changed += "IPv6 turned on for $($a.Name)"
    } else { OK "IPv6 already on for '$($a.Name)'." }
  }
}

# ---- 2. Network set to Private ----
Head 'Step 2 of 8  -  Network set to Private  (so the PS5 can see this PC)'
$live = @(Get-NetConnectionProfile | Where-Object { $_.IPv4Connectivity -match 'Internet|LocalNetwork' -or $_.IPv6Connectivity -match 'Internet|LocalNetwork' })
if (-not $live) { Warn 'No active network found.' }
else {
  foreach ($p in $live) {
    if ($p.NetworkCategory -eq 'Public') {
      Set-NetConnectionProfile -InterfaceIndex $p.InterfaceIndex -NetworkCategory Private
      Fixed "Network '$($p.Name)' set to Private."
      $global:changed += "Network '$($p.Name)' set to Private"
    } elseif ($p.NetworkCategory -eq 'DomainAuthenticated') {
      OK "Network '$($p.Name)' is a work/domain network (fine)."
    } else { OK "Network '$($p.Name)' already Private." }
  }
}

# ---- 3. Firewall ports the PS5 needs ----
Head 'Step 3 of 8  -  Firewall ports for the transfer  (TCP 1004-1005, UDP 1006)'
$candidates = @(
  "$env:ProgramFiles\GTA 6 Unlocks\resources\engine\SidesaveEngine.exe",
  "${env:ProgramFiles(x86)}\GTA 6 Unlocks\resources\engine\SidesaveEngine.exe",
  "$env:LOCALAPPDATA\Programs\GTA 6 Unlocks\resources\engine\SidesaveEngine.exe"
)
$exe = $candidates | Where-Object { $_ -and (Test-Path $_) } | Select-Object -First 1
if ($exe) {
  $blocks = Get-NetFirewallApplicationFilter -Program $exe | Get-NetFirewallRule | Where-Object Action -eq 'Block'
  if ($blocks) { $blocks | Remove-NetFirewallRule; Fixed "Removed $($blocks.Count) old block rule(s) for the app."; $global:changed += 'Removed firewall block rule(s) for the app' }
}
Get-NetFirewallRule -DisplayName 'GTA 6 Unlocks PS5 *' | Remove-NetFirewallRule
New-NetFirewallRule -DisplayName 'GTA 6 Unlocks PS5 transfer (TCP)' -Direction Inbound -Action Allow -Protocol TCP -LocalPort 1004-1005 -Profile Any -RemoteAddress LocalSubnet -Enabled True | Out-Null
New-NetFirewallRule -DisplayName 'GTA 6 Unlocks PS5 transfer (UDP)' -Direction Inbound -Action Allow -Protocol UDP -LocalPort 1006 -Profile Any -RemoteAddress LocalSubnet -Enabled True | Out-Null
Fixed 'Opened TCP 1004-1005 and UDP 1006 for your local network only.'
$global:changed += 'Firewall opened for the PS5 transfer ports (local network only)'
if ($exe) {
  Get-NetFirewallRule -DisplayName 'Sidesave engine' | Remove-NetFirewallRule
  New-NetFirewallRule -DisplayName 'Sidesave engine' -Direction Inbound -Action Allow -Program $exe -Profile Any -RemoteAddress LocalSubnet -Enabled True | Out-Null
  OK 'Also allowed the app itself through the firewall.'
} else { Warn 'App not found in the usual place - the port rules above still cover the transfer.' }

# ---- 4. Network discovery ----
Head 'Step 4 of 8  -  Network discovery  (helps the PS5 find this PC)'
Set-NetFirewallRule -DisplayGroup 'Network Discovery' -Enabled True -Profile Private 2>$null
Set-NetFirewallRule -DisplayGroup 'File and Printer Sharing' -Enabled True -Profile Private 2>$null
OK 'Network Discovery and File and Printer Sharing allowed on your private network.'

# ---- 5. Windows services ----
Head 'Step 5 of 8  -  Windows services the transfer and firewall need'
Svc 'BFE'       'Base Filtering Engine (firewall core)'
Svc 'mpssvc'    'Windows Defender Firewall'
Svc 'Dnscache'  'DNS Client'
Svc 'FDResPub'  'Function Discovery Resource Publication'
Svc 'fdPHost'   'Function Discovery Provider Host'
Svc 'SSDPSRV'   'SSDP Discovery'
Svc 'upnphost'  'UPnP Device Host'

# ---- 6. System clock ----
Head 'Step 6 of 8  -  System clock  (a wrong clock blocks the GarlicSaves sign-in)'
Svc 'W32Time' 'Windows Time'
& w32tm /resync /force 2>$null | Out-Null
OK ("Clock now reads: " + (Get-Date -Format 'ddd dd MMM yyyy, HH:mm') + ".  If that's wrong, fix your date/time and time zone.")

# ---- 7. GarlicSaves connection ----
Head 'Step 7 of 8  -  GarlicSaves connection'
$curl = Join-Path $env:SystemRoot 'System32\curl.exe'
if (Test-Path $curl) {
  & $curl -s --max-time 12 -o NUL https://garlicsaves.com/ 2>$null
  if ($LASTEXITCODE -eq 0) { OK 'GarlicSaves is reachable from this PC.' }
  else {
    Warn 'Could not reach GarlicSaves. Turn off any VPN, pause your antivirus web shield for 10 min, then retry.'
    $global:notes += 'GarlicSaves was not reachable - VPN or antivirus web shield is the usual cause.'
  }
  $ver = (& $curl -V 2>$null) -join ' '
  if ($ver -match '8\.8\.0') {
    Warn 'Your Windows curl is 8.8.0, which has a bug the app works around in v0.3.2+. Update GTA 6 Unlocks.'
    $global:notes += 'Windows curl 8.8.0 bug - update GTA 6 Unlocks to 0.3.2 or newer.'
  }
} else {
  Warn 'Windows curl.exe is missing. Update Windows (it comes with Windows 10 1803+ and Windows 11).'
  $global:notes += 'Windows curl.exe missing - update Windows.'
}

# ---- 8. VPN / third-party firewall / cleanup ----
Head 'Step 8 of 8  -  VPN, antivirus and cleanup'
$vpn = @(Get-NetAdapter | Where-Object { $_.Status -eq 'Up' -and ($_.InterfaceDescription -match 'VPN|TAP-|TUN|WireGuard|OpenVPN|Nord|Express|Proton|WARP|ZeroTier|Tailscale' -or $_.Name -match 'VPN|WireGuard|Nord|Express|Proton|WARP|ZeroTier|Tailscale') })
if ($vpn) { Warn "A VPN adapter looks active: $($vpn.Name -join ', '). Turn VPNs off during a transfer."; $global:notes += 'A VPN adapter was active - turn it off while using the app.' }
else { OK 'No VPN adapter active.' }

if ((Get-NetFirewallProfile -Profile Private).Enabled -eq $false) { Warn 'Windows Firewall is OFF for your private network. Turn it back on so the rules apply.' }
else { OK 'Windows Firewall is on and now allows the transfer.' }

$third = @(Get-CimInstance -Namespace root/SecurityCenter2 -ClassName FirewallProduct | ForEach-Object displayName | Where-Object { $_ -and $_ -notmatch 'Windows' })
if ($third) { Warn "Another firewall/antivirus found: $($third -join ', '). Allow GTA 6 Unlocks there too, or pause it during a transfer."; $global:notes += "Third-party firewall: $($third -join ', ')" }

ipconfig /flushdns | Out-Null
OK 'DNS cache flushed.'

# ---- summary ----
Write-Host ''
Write-Host '------------------------------------------------------------------' -ForegroundColor Green
if ($global:changed.Count) { Write-Host '  Done. Changes made:' -ForegroundColor Green; $global:changed | ForEach-Object { Write-Host "   + $_" -ForegroundColor Gray } }
else { Write-Host '  Everything was already set correctly - nothing to change.' -ForegroundColor Green }
if ($global:notes.Count) { Write-Host ''; Write-Host '  Please also check:' -ForegroundColor Yellow; $global:notes | ForEach-Object { Write-Host "   ! $_" -ForegroundColor Gray } }
Write-Host ''
Write-Host '  Still cannot transfer?' -ForegroundColor Green
Write-Host '   - Put your PS5 and PC on the SAME router (no guest Wi-Fi, no phone hotspot).' -ForegroundColor Gray
Write-Host '   - On the PS5: Auto-Sync Off, then delete the GTA VI saved data before sending' -ForegroundColor Gray
Write-Host '     (the app keeps a backup on your PC).' -ForegroundColor Gray
Write-Host '   - Keep laptops plugged in with the lid open during the transfer.' -ForegroundColor Gray
Write-Host '   - Last resort (needs a restart): open an admin command prompt and run' -ForegroundColor Gray
Write-Host '     netsh winsock reset  then restart your PC.' -ForegroundColor Gray
Write-Host '------------------------------------------------------------------' -ForegroundColor Green
Write-Host ''
Read-Host '  Press Enter to close'
#PSBODY

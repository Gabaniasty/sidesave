<#
  GTA 6 Unlocks - Network Fix
  ---------------------------
  Makes a Windows 10/11 PC ready for the GTA 6 Unlocks (Save Garage) PS5 save transfer.

  It fixes the usual causes of:
    * "Can't transfer data" (NW-102265-6)
    * "Can't find your other console" (CE-112025-1)
  all of which come from a Windows network/firewall setting, not from your saves.

  What it checks and fixes (nothing here ever touches your game saves):
    1. IPv6 turned on for your connected adapters (some routers need it for the transfer).
    2. Your network set to Private (on Public, Windows hides this PC from the PS5).
    3. Windows Firewall inbound rules the PS5 needs: TCP 1004-1005 and UDP 1006,
       limited to your local network only.
    4. Network Discovery + File and Printer Sharing allowed on Private.
    5. Any Windows block rule for the app removed; the DNS cache flushed.

  It reports what was already fine, what it changed, and what it can't fix for you
  (a different subnet, guest Wi-Fi, or a third-party firewall), with what to do next.

  Run it with the GTA6-Network-Fix.bat launcher (right-click -> Run as administrator).
  Open source: https://github.com/Gabaniasty/sidesave  (tools/GTA6-Network-Fix.ps1)
#>

$ErrorActionPreference = 'SilentlyContinue'

# --- tiny helpers for a readable report ---------------------------------------
function Line($tag, $color, $text) { Write-Host ("  [{0}] " -f $tag) -ForegroundColor $color -NoNewline; Write-Host $text }
function OK($t)    { Line 'OK   ' 'Green'   $t }
function Fixed($t) { Line 'FIXED' 'Cyan'    $t }
function Warn($t)  { Line 'CHECK' 'Yellow'  $t }
function Head($t)  { Write-Host ''; Write-Host $t -ForegroundColor White }

$changed = @()
$warnings = @()

Clear-Host
Write-Host '==================================================================' -ForegroundColor Magenta
Write-Host '  GTA 6 Unlocks - Network Fix' -ForegroundColor Magenta
Write-Host '  Gets your PC ready to send saves to your PS5.' -ForegroundColor Gray
Write-Host '  It does NOT touch your saves. A backup stays on your PC either way.' -ForegroundColor Gray
Write-Host '==================================================================' -ForegroundColor Magenta

# --- 1. IPv6 ------------------------------------------------------------------
Head '1. IPv6 (some routers need it for the PS5 transfer)'
$adapters = @(Get-NetAdapter -Physical | Where-Object Status -eq 'Up')
if (-not $adapters) {
  Warn 'No connected network adapter found. Plug in or join Wi-Fi, then run this again.'
  $warnings += 'This PC was not connected to any network.'
} else {
  foreach ($a in $adapters) {
    $b = Get-NetAdapterBinding -Name $a.Name -ComponentID ms_tcpip6
    if ($b -and -not $b.Enabled) {
      Enable-NetAdapterBinding -Name $a.Name -ComponentID ms_tcpip6
      Fixed "IPv6 turned on for '$($a.Name)'."
      $changed += "IPv6 on for $($a.Name)"
    } else {
      OK "IPv6 already on for '$($a.Name)'."
    }
  }
}

# --- 2. Network profile Private ----------------------------------------------
Head '2. Network set to Private (so the PS5 can see this PC)'
$live = @(Get-NetConnectionProfile | Where-Object { $_.IPv4Connectivity -match 'Internet|LocalNetwork' -or $_.IPv6Connectivity -match 'Internet|LocalNetwork' })
if (-not $live) {
  Warn 'No active network profile found.'
} else {
  foreach ($p in $live) {
    if ($p.NetworkCategory -eq 'Public') {
      Set-NetConnectionProfile -InterfaceIndex $p.InterfaceIndex -NetworkCategory Private
      Fixed "Network '$($p.Name)' set to Private."
      $changed += "Network '$($p.Name)' set to Private"
    } elseif ($p.NetworkCategory -eq 'DomainAuthenticated') {
      OK "Network '$($p.Name)' is a work/domain network (fine)."
    } else {
      OK "Network '$($p.Name)' already Private."
    }
  }
}

# --- 3. Firewall rules the PS5 needs -----------------------------------------
Head '3. Windows Firewall rules for the transfer (TCP 1004-1005, UDP 1006)'

# Find the installed engine, so the rules can be scoped to it. Port rules are added either way.
$exeCandidates = @(
  "$env:ProgramFiles\GTA 6 Unlocks\resources\engine\SidesaveEngine.exe",
  "${env:ProgramFiles(x86)}\GTA 6 Unlocks\resources\engine\SidesaveEngine.exe",
  "$env:LOCALAPPDATA\Programs\GTA 6 Unlocks\resources\engine\SidesaveEngine.exe"
)
$exe = $exeCandidates | Where-Object { $_ -and (Test-Path $_) } | Select-Object -First 1

# Remove any block rule for the engine (Windows adds one if you ever clicked Cancel on its "allow access" popup).
if ($exe) {
  $blocks = Get-NetFirewallApplicationFilter -Program $exe | Get-NetFirewallRule | Where-Object { $_.Action -eq 'Block' }
  if ($blocks) {
    $blocks | Remove-NetFirewallRule
    Fixed "Removed $($blocks.Count) old block rule(s) for the app."
    $changed += 'Removed firewall block rule(s) for the app'
  }
}

# Clear our own old rules, then add fresh ones (idempotent).
Get-NetFirewallRule -DisplayName 'GTA 6 Unlocks PS5 *' | Remove-NetFirewallRule
New-NetFirewallRule -DisplayName 'GTA 6 Unlocks PS5 transfer (TCP)' -Direction Inbound -Action Allow -Protocol TCP -LocalPort 1004-1005 -Profile Any -RemoteAddress LocalSubnet -Enabled True | Out-Null
New-NetFirewallRule -DisplayName 'GTA 6 Unlocks PS5 transfer (UDP)' -Direction Inbound -Action Allow -Protocol UDP -LocalPort 1006 -Profile Any -RemoteAddress LocalSubnet -Enabled True | Out-Null
Fixed 'Added inbound rules for TCP 1004-1005 and UDP 1006 (your local network only).'
$changed += 'Firewall opened for the PS5 transfer ports (local network only)'

if ($exe) {
  Get-NetFirewallRule -DisplayName 'Sidesave engine' | Remove-NetFirewallRule
  New-NetFirewallRule -DisplayName 'Sidesave engine' -Direction Inbound -Action Allow -Program $exe -Profile Any -RemoteAddress LocalSubnet -Enabled True | Out-Null
  OK "Also allowed the app itself through the firewall ($exe)."
} else {
  Warn 'The app was not found in the usual place; the port rules above cover the transfer anyway.'
}

# --- 4. Network discovery -----------------------------------------------------
Head '4. Network discovery (helps the PS5 find this PC)'
Set-NetFirewallRule -DisplayGroup 'Network Discovery' -Enabled True -Profile Private 2>$null
Set-NetFirewallRule -DisplayGroup 'File and Printer Sharing' -Enabled True -Profile Private 2>$null
Fixed 'Network Discovery and File and Printer Sharing allowed on your private network.'
$changed += 'Network discovery enabled on Private'

# --- 5. Firewall on? DNS flush -----------------------------------------------
Head '5. Final checks'
$fwPriv = Get-NetFirewallProfile -Profile Private
if ($fwPriv.Enabled -eq $false) { Warn 'Windows Firewall is OFF for your private network. The rules above still apply if you turn it back on.' }
else { OK 'Windows Firewall is on and now allows the transfer.' }

$third = @(Get-CimInstance -Namespace root/SecurityCenter2 -ClassName FirewallProduct | ForEach-Object { $_.displayName } | Where-Object { $_ -and $_ -notmatch 'Windows' })
if ($third) {
  Warn "Another firewall/antivirus is installed: $($third -join ', '). These rules don't reach it - allow GTA 6 Unlocks there too, or pause it during a transfer."
  $warnings += "Third-party firewall: $($third -join ', ')"
}

ipconfig /flushdns | Out-Null
OK 'DNS cache flushed.'

# --- summary ------------------------------------------------------------------
Write-Host ''
Write-Host '------------------------------------------------------------------' -ForegroundColor Magenta
if ($changed.Count) {
  Write-Host '  Done. Changes made:' -ForegroundColor Green
  $changed | ForEach-Object { Write-Host "   - $_" -ForegroundColor Gray }
} else {
  Write-Host '  Everything was already set correctly - nothing needed changing.' -ForegroundColor Green
}
if ($warnings.Count) {
  Write-Host ''
  Write-Host '  Please also check:' -ForegroundColor Yellow
  $warnings | ForEach-Object { Write-Host "   - $_" -ForegroundColor Gray }
}
Write-Host ''
Write-Host '  Still cannot transfer?' -ForegroundColor White
Write-Host '   - Put your PS5 and PC on the SAME router (no guest Wi-Fi, no phone hotspot).' -ForegroundColor Gray
Write-Host '   - On the PS5: Settings > Saved Data > Auto-Sync > Off, then delete the GTA VI' -ForegroundColor Gray
Write-Host '     saved data before sending (the app keeps a backup on your PC).' -ForegroundColor Gray
Write-Host '   - Keep laptops plugged in with the lid open during the transfer.' -ForegroundColor Gray
Write-Host '------------------------------------------------------------------' -ForegroundColor Magenta
Write-Host ''
Read-Host 'Press Enter to close'

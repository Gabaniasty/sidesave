@echo off
title GTA 6 Unlocks - Network Fix
rem ============================================================================
rem  GTA 6 Unlocks - Network Fix  (one file, nothing else needed)
rem  Right-click this file and choose "Run as administrator".
rem  It gets your PC ready to send saves to your PS5 and fixes the common cause
rem  of "Can't transfer data" (NW-102265-6). It NEVER touches your game saves.
rem  Open source: https://github.com/Gabaniasty/sidesave  (tools/)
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
try { $Host.UI.RawUI.WindowTitle = 'GTA 6 Unlocks - Network Fix' } catch {}

function Head($t){ Write-Host ''; Write-Host $t -ForegroundColor Green }
function OK($t){    Write-Host '  [ OK  ] ' -ForegroundColor Green  -NoNewline; Write-Host $t -ForegroundColor Gray }
function Fixed($t){ Write-Host '  [FIXED] ' -ForegroundColor Cyan   -NoNewline; Write-Host $t -ForegroundColor White }
function Warn($t){  Write-Host '  [CHECK] ' -ForegroundColor Yellow -NoNewline; Write-Host $t -ForegroundColor Gray }

$changed = @(); $notes = @()
Clear-Host
Write-Host '==================================================================' -ForegroundColor Green
Write-Host '   GTA 6 Unlocks  -  Network Fix' -ForegroundColor Green
Write-Host '   Gets your PC ready to send saves to your PS5.' -ForegroundColor DarkGray
Write-Host "   Fixes ""Can't transfer data"" (NW-102265-6). It never touches your saves." -ForegroundColor DarkGray
Write-Host '==================================================================' -ForegroundColor Green

# ---- 1. IPv6 ----
Head 'Step 1 of 6  -  IPv6  (some routers need it for the PS5 transfer)'
$adapters = @(Get-NetAdapter -Physical | Where-Object Status -eq 'Up')
if (-not $adapters) {
  Warn 'No connected network adapter. Connect this PC to your network and run again.'
  $notes += 'This PC was not connected to any network.'
} else {
  foreach ($a in $adapters) {
    $bind = Get-NetAdapterBinding -Name $a.Name -ComponentID ms_tcpip6
    if ($bind -and -not $bind.Enabled) {
      Enable-NetAdapterBinding -Name $a.Name -ComponentID ms_tcpip6
      Fixed "IPv6 turned on for '$($a.Name)'."
      $changed += "IPv6 turned on for $($a.Name)"
    } else { OK "IPv6 already on for '$($a.Name)'." }
  }
}

# ---- 2. Network set to Private ----
Head 'Step 2 of 6  -  Network set to Private  (so the PS5 can see this PC)'
$live = @(Get-NetConnectionProfile | Where-Object { $_.IPv4Connectivity -match 'Internet|LocalNetwork' -or $_.IPv6Connectivity -match 'Internet|LocalNetwork' })
if (-not $live) { Warn 'No active network found.' }
else {
  foreach ($p in $live) {
    if ($p.NetworkCategory -eq 'Public') {
      Set-NetConnectionProfile -InterfaceIndex $p.InterfaceIndex -NetworkCategory Private
      Fixed "Network '$($p.Name)' set to Private."
      $changed += "Network '$($p.Name)' set to Private"
    } elseif ($p.NetworkCategory -eq 'DomainAuthenticated') {
      OK "Network '$($p.Name)' is a work/domain network (fine)."
    } else { OK "Network '$($p.Name)' already Private." }
  }
}

# ---- 3. Firewall ports the PS5 needs ----
Head 'Step 3 of 6  -  Firewall ports for the transfer  (TCP 1004-1005, UDP 1006)'
$candidates = @(
  "$env:ProgramFiles\GTA 6 Unlocks\resources\engine\SidesaveEngine.exe",
  "${env:ProgramFiles(x86)}\GTA 6 Unlocks\resources\engine\SidesaveEngine.exe",
  "$env:LOCALAPPDATA\Programs\GTA 6 Unlocks\resources\engine\SidesaveEngine.exe"
)
$exe = $candidates | Where-Object { $_ -and (Test-Path $_) } | Select-Object -First 1
if ($exe) {
  $blocks = Get-NetFirewallApplicationFilter -Program $exe | Get-NetFirewallRule | Where-Object Action -eq 'Block'
  if ($blocks) { $blocks | Remove-NetFirewallRule; Fixed "Removed $($blocks.Count) old block rule(s) for the app."; $changed += 'Removed firewall block rule(s) for the app' }
}
Get-NetFirewallRule -DisplayName 'GTA 6 Unlocks PS5 *' | Remove-NetFirewallRule
New-NetFirewallRule -DisplayName 'GTA 6 Unlocks PS5 transfer (TCP)' -Direction Inbound -Action Allow -Protocol TCP -LocalPort 1004-1005 -Profile Any -RemoteAddress LocalSubnet -Enabled True | Out-Null
New-NetFirewallRule -DisplayName 'GTA 6 Unlocks PS5 transfer (UDP)' -Direction Inbound -Action Allow -Protocol UDP -LocalPort 1006 -Profile Any -RemoteAddress LocalSubnet -Enabled True | Out-Null
Fixed 'Opened TCP 1004-1005 and UDP 1006 for your local network only.'
$changed += 'Firewall opened for the PS5 transfer ports (local network only)'
if ($exe) {
  Get-NetFirewallRule -DisplayName 'Sidesave engine' | Remove-NetFirewallRule
  New-NetFirewallRule -DisplayName 'Sidesave engine' -Direction Inbound -Action Allow -Program $exe -Profile Any -RemoteAddress LocalSubnet -Enabled True | Out-Null
  OK 'Also allowed the app itself through the firewall.'
} else { Warn 'App not found in the usual place - the port rules above still cover the transfer.' }

# ---- 4. Network discovery ----
Head 'Step 4 of 6  -  Network discovery  (helps the PS5 find this PC)'
Set-NetFirewallRule -DisplayGroup 'Network Discovery' -Enabled True -Profile Private 2>$null
Set-NetFirewallRule -DisplayGroup 'File and Printer Sharing' -Enabled True -Profile Private 2>$null
Fixed 'Network Discovery and File and Printer Sharing allowed on your private network.'
$changed += 'Network discovery enabled on Private'

# ---- 5. Firewall on / third-party ----
Head 'Step 5 of 6  -  Final checks'
if ((Get-NetFirewallProfile -Profile Private).Enabled -eq $false) { Warn 'Windows Firewall is OFF for your private network. Turn it back on - these rules then apply.' }
else { OK 'Windows Firewall is on and now allows the transfer.' }
$third = @(Get-CimInstance -Namespace root/SecurityCenter2 -ClassName FirewallProduct | ForEach-Object displayName | Where-Object { $_ -and $_ -notmatch 'Windows' })
if ($third) { Warn "Another firewall/antivirus found: $($third -join ', '). Allow GTA 6 Unlocks there too, or pause it during a transfer."; $notes += "Third-party firewall: $($third -join ', ')" }

# ---- 6. Refresh ----
Head 'Step 6 of 6  -  Refresh network'
ipconfig /flushdns | Out-Null
OK 'DNS cache flushed.'

# ---- summary ----
Write-Host ''
Write-Host '------------------------------------------------------------------' -ForegroundColor Green
if ($changed.Count) { Write-Host '  Done. Changes made:' -ForegroundColor Green; $changed | ForEach-Object { Write-Host "   + $_" -ForegroundColor Gray } }
else { Write-Host '  Everything was already set correctly - nothing to change.' -ForegroundColor Green }
if ($notes.Count) { Write-Host ''; Write-Host '  Please also check:' -ForegroundColor Yellow; $notes | ForEach-Object { Write-Host "   ! $_" -ForegroundColor Gray } }
Write-Host ''
Write-Host '  Still cannot transfer?' -ForegroundColor Green
Write-Host '   - Put your PS5 and PC on the SAME router (no guest Wi-Fi, no phone hotspot).' -ForegroundColor Gray
Write-Host '   - On the PS5: Auto-Sync Off, then delete the GTA VI saved data before sending' -ForegroundColor Gray
Write-Host '     (the app keeps a backup on your PC).' -ForegroundColor Gray
Write-Host '   - Keep laptops plugged in with the lid open during the transfer.' -ForegroundColor Gray
Write-Host '------------------------------------------------------------------' -ForegroundColor Green
Write-Host ''
Read-Host '  Press Enter to close'
#PSBODY

; Stops early on a Windows too old for the app: the save engine talks to GarlicSaves through the curl.exe that
; Windows 10 (1803 and newer) and Windows 11 ship in System32. Everything else the app needs is in the installer.
!macro customInit
  IfFileExists "$WINDIR\System32\curl.exe" curl_ok 0
  IfFileExists "$WINDIR\Sysnative\curl.exe" curl_ok 0
    MessageBox MB_OK|MB_ICONSTOP "GTA 6 Unlocks needs Windows 10 (version 1803 or newer) or Windows 11.$\r$\n$\r$\nUpdate Windows in Settings › Windows Update, then run this installer again."
    Quit
  curl_ok:
!macroend

; Lets the PS5 reach the save engine during Data Transfer (it connects back on TCP 1004-1005 and UDP 1006).
; One rule for the engine program on every network profile, but only from the local network (remoteip=localsubnet):
; many home Wi-Fi connections are marked Public by Windows, where the old private/domain-only rule didn't apply and the
; PS5 couldn't connect. Before adding it, every rule Windows has for the engine program is removed: a player who once
; pressed Cancel on Windows' "allow access" prompt has block rules for it, and a block rule beats any allow rule.
; Runs on every install and auto-update (the installer is elevated); removed again on uninstall.
!macro customInstall
  nsExec::ExecToLog 'netsh advfirewall firewall delete rule name="Sidesave engine"'
  nsExec::ExecToLog 'netsh advfirewall firewall delete rule name=all program="$INSTDIR\resources\engine\SidesaveEngine.exe"'
  nsExec::ExecToLog 'netsh advfirewall firewall add rule name="Sidesave engine" dir=in action=allow program="$INSTDIR\resources\engine\SidesaveEngine.exe" enable=yes profile=any remoteip=localsubnet'
!macroend

!macro customUnInstall
  nsExec::ExecToLog 'netsh advfirewall firewall delete rule name="Sidesave engine"'
!macroend

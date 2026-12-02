; Lets the PS5 reach the save engine during Data Transfer (it connects back on TCP 1004-1005 and UDP 1006).
; One rule for the engine program on private and domain networks; removed again on uninstall.
!macro customInstall
  nsExec::ExecToLog 'netsh advfirewall firewall delete rule name="Sidesave engine"'
  nsExec::ExecToLog 'netsh advfirewall firewall add rule name="Sidesave engine" dir=in action=allow program="$INSTDIR\resources\engine\SidesaveEngine.exe" enable=yes profile=private,domain'
!macroend

!macro customUnInstall
  nsExec::ExecToLog 'netsh advfirewall firewall delete rule name="Sidesave engine"'
!macroend

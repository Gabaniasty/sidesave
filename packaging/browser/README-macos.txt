GTA 6 Unlocks {version}, browser version for macOS
==================================================

Edits your GTA VI story-mode save on a PS5 or PS5 Pro from this Mac. The app runs in your web browser; this folder
holds everything else.

You need
- macOS 12 or newer (Apple Silicon or Intel), on the same home network as the PS5, with no VPN.
- Python 3.9 or newer: https://www.python.org/downloads/macos/ (the first start tells you if it's missing).
- An internet connection the first time (it installs two Python packages, psutil and cryptography).

Start it
1. Move this GTA6Unlocks folder where you want to keep it (Applications or Documents, for example).
2. Double-click "Start GTA 6 Unlocks".
3. The first time, macOS blocks it because it isn't from Apple's developer program. Click Done, open System Settings
   > Privacy & Security, scroll to Security, click "Open Anyway" next to "Start GTA 6 Unlocks", enter your password and
   click "Open Anyway" again. (macOS 14 and older: Control-click it, choose Open, then Open.)
   Or, in Terminal:  bash "/path/to/GTA6Unlocks/Start GTA 6 Unlocks.command"
4. A Terminal window opens and sets things up (first start only, about a minute), then your browser opens the app at
   http://127.0.0.1:7290 . Keep the Terminal window open while you use it.

So the PS5 can reach this Mac (TCP 1004-1005, UDP 1006)
- If macOS asks whether "Python" may accept incoming network connections: Allow.
- macOS 15 and newer: if it asks whether "Terminal" may find devices on your local network: Allow. Clicked Don't
  Allow? System Settings > Privacy & Security > Local Network: turn on Terminal, then start the app again.
- Firewall on? System Settings > Network > Firewall > Options: "Block all incoming connections" off, and Python set
  to "Allow incoming connections".

Stop it: close the browser tab (it stops by itself shortly after) or the Terminal window.

Updates: this version doesn't update itself. When a new one is out, the app says so with a download button. Download
the new zip and replace this folder with the new one. Your saves, backups, PS5 pairing and sign-in are kept: they
live in ~/Library/Application Support/SaveGarage, shared with the desktop app.

Full guide: https://github.com/Gabaniasty/sidesave/blob/main/docs/SETUP-MACOS.md

Built on Save Garage's save engine (GNU GPL v3, see LICENSE, NOTICE-SaveGarage and CREDITS.md in the app folder).

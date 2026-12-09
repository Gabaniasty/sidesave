GTA 6 Unlocks {version}, browser version for Linux
==================================================

Edits your GTA VI story-mode save on a PS5 or PS5 Pro from this computer. The app runs in your web browser; this
folder holds everything else.

You need
- A 64-bit Linux desktop on the same home network as the PS5, with no VPN.
- Python 3.9 or newer with venv, and curl. On Debian, Ubuntu or Mint:  sudo apt install python3 python3-venv curl
- An internet connection the first time (it installs two Python packages, psutil and cryptography).

Start it
1. Unpack this folder where you want to keep it.
2. In a terminal:  cd GTA6Unlocks && ./start-gta6unlocks.sh
3. The first start sets things up (about a minute), then your browser opens the app at http://127.0.0.1:7290 .
   Keep the terminal open while you use it; Ctrl+C stops it.

So the PS5 can reach this computer (TCP 1004-1005, UDP 1006)
Linux keeps ports below 1024 for root. The start script checks, and offers to run ./fix-network-linux.sh, which:
- lets apps use ports 1004 and up (sysctl net.ipv4.ip_unprivileged_port_start=1004, kept in
  /etc/sysctl.d/99-gta6unlocks.conf);
- if ufw or firewalld is on, opens TCP 1004-1005 and UDP 1006 for your home network.
It lists exactly that and asks before changing anything (sudo asks for your password). ./fix-network-linux.sh --undo
takes it all back. Prefer doing it by hand?
  sudo sysctl -w net.ipv4.ip_unprivileged_port_start=1004
  sudo ufw allow 1004:1005/tcp && sudo ufw allow 1006/udp                   (with ufw)
  sudo firewall-cmd --add-port=1004-1005/tcp --add-port=1006/udp            (with firewalld)

Updates: this version doesn't update itself. When a new one is out, the app says so with a download button. Unpack
the new one in place of this folder. Your saves, backups, PS5 pairing and sign-in are kept: they live in
~/.local/share/SaveGarage, shared with the desktop app.

Full guide: https://github.com/Gabaniasty/sidesave/blob/main/docs/SETUP-LINUX.md

Built on Save Garage's save engine (GNU GPL v3, see LICENSE, NOTICE-SaveGarage and CREDITS.md in the app folder).

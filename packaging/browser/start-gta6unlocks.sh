#!/bin/sh
# GTA 6 Unlocks, browser version, for Linux. Run it from a terminal: ./start-gta6unlocks.sh
# The first time it sets itself up (needs Python 3.9 or newer with venv, curl, and an internet connection), then it
# opens the app in your browser. Keep the terminal open while you use it; Ctrl+C stops it.
# Made by scripts/package-browser.py.
HERE="$(cd "$(dirname "$0")" && pwd)" || exit 1
cd "$HERE/app" || exit 1

DATA="${XDG_DATA_HOME:-$HOME/.local/share}/Sidesave"
VENV="$DATA/browser-venv"

say() { printf '%s\n' "$*"; }
fail() { say ""; say "$*"; exit 1; }
ok_python() { "$1" -c 'import sys; sys.exit(0 if sys.version_info >= (3, 9) else 1)' >/dev/null 2>&1; }

say "GTA 6 Unlocks (browser version)"
say "Keep this terminal open while you use the app. Press Ctrl+C here to stop it."
say ""

PY=""
for c in python3.14 python3.13 python3.12 python3.11 python3.10 python3.9 python3; do
  if command -v "$c" >/dev/null 2>&1 && ok_python "$c"; then PY="$(command -v "$c")"; break; fi
done
[ -n "$PY" ] || fail "GTA 6 Unlocks needs Python 3.9 or newer. Install python3 with your package manager (for example: sudo apt install python3 python3-venv), then run this again."
command -v curl >/dev/null 2>&1 || fail "GTA 6 Unlocks needs curl to reach GarlicSaves. Install it (for example: sudo apt install curl), then run this again."

mkdir -p "$DATA" || fail "Could not create $DATA."
if [ -x "$VENV/bin/python" ] && ! "$VENV/bin/python" -c 'import sys' >/dev/null 2>&1; then rm -rf "$VENV"; fi
if [ ! -x "$VENV/bin/python" ]; then
  say "Setting up (first start only, takes a minute) with $("$PY" -V 2>&1) ..."
  if ! "$PY" -m venv "$VENV"; then
    rm -rf "$VENV"
    fail "Python's venv module is missing. On Debian, Ubuntu or Mint: sudo apt install python3-venv (or python3.X-venv for your version), then run this again."
  fi
fi
if ! "$VENV/bin/python" -c 'import psutil, cryptography' >/dev/null 2>&1 || ! cmp -s requirements.txt "$VENV/sidesave-requirements.txt"; then
  say "Installing what the save engine needs (psutil, cryptography) ..."
  "$VENV/bin/python" -m pip install --quiet --disable-pip-version-check --upgrade pip >/dev/null 2>&1
  "$VENV/bin/python" -m pip install --quiet --disable-pip-version-check -r requirements.txt \
    || fail "Could not install what the save engine needs. Check the internet connection and try again."
  cp requirements.txt "$VENV/sidesave-requirements.txt"
fi

# The PS5 connects back on TCP 1004-1005 and UDP 1006. Linux keeps ports below 1024 for root unless told otherwise.
START="$(cat /proc/sys/net/ipv4/ip_unprivileged_port_start 2>/dev/null || echo 1024)"
if [ "$START" -gt 1004 ] 2>/dev/null; then
  say "Linux doesn't let apps use ports 1004-1006 yet, so the PS5 won't be able to reach GTA 6 Unlocks."
  say "./fix-network-linux.sh allows them (and opens them in ufw or firewalld if one is on). It says what it"
  say "changes, and asks for your password, before changing anything. ./fix-network-linux.sh --undo puts it back."
  if [ -t 0 ]; then
    printf 'Run it now? [y/N] '
    read -r answer
    case "$answer" in
      y|Y|yes|YES) sh "$HERE/fix-network-linux.sh" ;;
      *) say "Not changed. You can still edit saves; copying to and from the PS5 needs the ports." ;;
    esac
  fi
  say ""
fi

say "Starting. Your browser opens GTA 6 Unlocks at http://127.0.0.1:7290"
say ""
exec "$VENV/bin/python" launch.py "$@"

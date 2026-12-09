#!/bin/bash
# GTA 6 Unlocks, browser version, for macOS. Double-click to start: the first time it sets itself up (needs Python 3.9
# or newer and an internet connection), then it opens the app in your browser. Keep this window open while you use it.
# Made by scripts/package-browser.py; macOS ships bash 3.2, so nothing newer is used here.
cd "$(dirname "$0")/app" || exit 1

DATA="$HOME/Library/Application Support/Sidesave"
VENV="$DATA/browser-venv"
PY_URL="https://www.python.org/downloads/macos/"

say() { printf '%s\n' "$*"; }
fail() {
  say ""
  say "$*"
  say ""
  say "Press Return to close this window."
  read -r _
  exit 1
}
ok_python() { "$1" -c 'import sys; sys.exit(0 if sys.version_info >= (3, 9) else 1)' >/dev/null 2>&1; }

say "GTA 6 Unlocks (browser version)"
say "Keep this window open while you use the app. To stop it, close the browser tab, or this window."
say ""

# A Python 3.9 or newer: python.org's first, then Homebrew's, then any on PATH. Apple's /usr/bin/python3 only when the
# command line tools are installed (otherwise running it opens their installer instead of Python).
PY=""
for c in /Library/Frameworks/Python.framework/Versions/Current/bin/python3 \
         /opt/homebrew/bin/python3 /usr/local/bin/python3 \
         python3.14 python3.13 python3.12 python3.11 python3.10 python3.9; do
  if command -v "$c" >/dev/null 2>&1 && ok_python "$c"; then PY="$(command -v "$c")"; break; fi
done
if [ -z "$PY" ] && xcode-select -p >/dev/null 2>&1 && ok_python /usr/bin/python3; then PY=/usr/bin/python3; fi
if [ -z "$PY" ]; then
  open "$PY_URL" >/dev/null 2>&1
  fail "GTA 6 Unlocks needs Python 3.9 or newer. Your browser now shows python.org: download the macOS installer, run it, then double-click Start GTA 6 Unlocks again."
fi

# Its own virtual environment, outside this folder so a new version of the zip keeps it. Made again when the Python it
# was made with is gone (for example after a Python upgrade).
mkdir -p "$DATA" || fail "Could not create $DATA."
if [ -x "$VENV/bin/python" ] && ! "$VENV/bin/python" -c 'import sys' >/dev/null 2>&1; then rm -rf "$VENV"; fi
if [ ! -x "$VENV/bin/python" ]; then
  say "Setting up (first start only, takes a minute) with $("$PY" -V 2>&1) ..."
  "$PY" -m venv "$VENV" || fail "Could not set up Python's virtual environment in $VENV."
fi
if ! "$VENV/bin/python" -c 'import psutil, cryptography' >/dev/null 2>&1 || ! cmp -s requirements.txt "$VENV/sidesave-requirements.txt"; then
  say "Installing what the save engine needs (psutil, cryptography) ..."
  "$VENV/bin/python" -m pip install --quiet --disable-pip-version-check --upgrade pip >/dev/null 2>&1
  "$VENV/bin/python" -m pip install --quiet --disable-pip-version-check -r requirements.txt \
    || fail "Could not install what the save engine needs. Check the internet connection and try again."
  cp requirements.txt "$VENV/sidesave-requirements.txt"
fi

say "Starting. Your browser opens GTA 6 Unlocks at http://127.0.0.1:7290"
say "If macOS asks whether Python may accept incoming network connections, click Allow (the PS5 connects to this Mac)."
say "If it asks whether Terminal may find devices on your local network, click Allow."
say ""
exec "$VENV/bin/python" launch.py "$@"

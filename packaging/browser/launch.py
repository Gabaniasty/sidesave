"""Starts the save engine for the browser version of GTA 6 Unlocks (macOS and Linux; scripts/package-browser.py).

The launcher (Start GTA 6 Unlocks.command, start-gta6unlocks.sh) runs this with the Python in its own virtual
environment. It starts the engine from source (engine/main.py, Save Garage's engine with this app's patches), which
serves this app (ui/) at http://127.0.0.1:7290 and opens it in the default browser. Nothing in the engine is changed
here:

- the file types the page needs are registered first (a missing or odd mime.types would serve .js as text/plain,
  and browsers refuse to run a module script served that way);
- SAVEGARAGE_DESKTOP=1 gives the engine the same per-user data folder as the desktop app (saves, backups and the PS5
  pairing are shared with it), opens the browser, and on a Mac stops the engine a while after the page is closed;
- port 7290, not Save Garage's own 7283, so both can be installed; SAVEGARAGE_PORT changes it. Started again while it
  runs, the engine only opens the page again.

It also looks for a new version of GTA 6 Unlocks, for the page: the engine's Content-Security-Policy lets the page
talk to its own address only, so the page can't ask GitHub itself. Once at start and every 3 hours, one GET of this
repository's latest release (with curl, like the engine's own requests: python.org's Python on a Mac often has no
certificates for urllib), and the answer's version, download and notes go to ui/sidesave-latest.json, which the page
reads (src/lib/browserShell.ts). Nothing is downloaded or installed.
"""
import json
import mimetypes
import os
import runpy
import shutil
import subprocess
import sys
import threading
import time
from pathlib import Path

HERE = Path(__file__).resolve().parent
LATEST_API = 'https://api.github.com/repos/Gabaniasty/sidesave/releases/latest'
LATEST_FILE = HERE / 'ui' / 'sidesave-latest.json'
CHECK_EVERY = 3 * 3600


def check_latest():
    """One look at the latest release; writes LATEST_FILE, or leaves it as it is when there's no answer."""
    curl = shutil.which('curl')
    if not curl:
        return
    try:
        r = subprocess.run([curl, '-fsSL', '--max-time', '20', '-A', 'GTA6Unlocks-browser-update-check',
                            '-H', 'Accept: application/vnd.github+json', LATEST_API],
                           capture_output=True, timeout=30)
        if r.returncode:
            return
        j = json.loads(r.stdout.decode('utf-8'))
        assets = [{'name': str(a.get('name', '')), 'url': str(a.get('browser_download_url', ''))}
                  for a in j.get('assets') or [] if isinstance(a, dict)]
        out = {'tag': str(j.get('tag_name') or ''), 'page': str(j.get('html_url') or ''), 'assets': assets,
               'notes': str(j.get('body') or '')[:8000], 'checked': int(time.time())}
        tmp = LATEST_FILE.with_suffix('.tmp')
        tmp.write_text(json.dumps(out), encoding='utf-8')
        os.replace(tmp, LATEST_FILE)
    except (OSError, ValueError, subprocess.SubprocessError):
        pass


def update_watch():
    while True:
        check_latest()
        time.sleep(CHECK_EVERY)

for ext, kind in (('.js', 'text/javascript'), ('.mjs', 'text/javascript'), ('.css', 'text/css'),
                  ('.json', 'application/json'), ('.webp', 'image/webp'), ('.svg', 'image/svg+xml'),
                  ('.woff2', 'font/woff2'), ('.mp3', 'audio/mpeg'), ('.wasm', 'application/wasm')):
    mimetypes.add_type(kind, ext)

os.environ.setdefault('SAVEGARAGE_DESKTOP', '1')
os.environ.setdefault('SAVEGARAGE_PORT', '7290')

threading.Thread(target=update_watch, daemon=True).start()

main = HERE / 'engine' / 'main.py'
sys.argv = [str(main)] + sys.argv[1:]
sys.path.insert(0, str(main.parent))
runpy.run_path(str(main), run_name='__main__')

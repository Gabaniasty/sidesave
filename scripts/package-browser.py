"""Builds the browser versions of GTA 6 Unlocks for macOS and Linux, on any computer (Windows included), without CI.

    npm run build
    python scripts/package-browser.py [--only macos|linux] [--sg vendor/save-garage] [--out release]

Makes release/GTA6Unlocks-mac-browser.zip and release/GTA6Unlocks-linux-browser.tar.gz (constant names, so
.../releases/latest/download/<name> always points at the newest), and prints their SHA-256. Each holds one folder:

    GTA6Unlocks/
      Start GTA 6 Unlocks.command   (macOS)  or  start-gta6unlocks.sh + fix-network-linux.sh  (Linux)
      README.txt
      app/
        engine/        Save Garage's engine with this app's patches (scripts/patch-engine.py), as Python source
        vendor/        the engine's own vendor folder
        ui/            this app (dist/), told it runs as the browser version
        launch.py      starts the engine (packaging/browser/launch.py)
        requirements.txt, LICENSE, NOTICE-SaveGarage, CREDITS.md

The launcher makes a Python virtual environment the first time (python.org's Python 3.9+ on a Mac; python3 + venv on
Linux), installs requirements.txt, and runs the engine from source, which serves ui/ and opens the browser. The same
way Save Garage ships its own Mac zip (its scripts/package_release.sh), so nothing has to be compiled per system.

The page learns it's the browser version from ui/sidesave-package.js, loaded by ui/index.html (window.__SIDESAVE_PACKAGE__):
src/lib/browserShell.ts then gives it the version, an update check against this repository's latest release (with
the download for this package) and network guidance for the system, in place of the desktop app's window.sidesave.
No build.json is written, so the engine's own updater (Save Garage's releases) never replaces anything here.
"""
import argparse
import gzip
import hashlib
import io
import json
import shutil
import subprocess
import sys
import tarfile
import time
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
PKG = ROOT / 'packaging' / 'browser'
TOP = 'GTA6Unlocks'
ASSETS = {'macos': 'GTA6Unlocks-mac-browser.zip', 'linux': 'GTA6Unlocks-linux-browser.tar.gz'}
LAUNCHERS = {'macos': ['Start GTA 6 Unlocks.command'], 'linux': ['start-gta6unlocks.sh', 'fix-network-linux.sh']}
SKIP = {'__pycache__', '.DS_Store'}


def text(path):
    """A text file with LF line ends, whatever the checkout did to it."""
    return path.read_bytes().replace(b'\r\n', b'\n')


def tree(src, arc):
    """(archive name, bytes) for every file under src, sorted, without caches."""
    out = []
    for p in sorted(src.rglob('*')):
        if p.is_file() and not (set(p.relative_to(src).parts) & SKIP) and p.suffix != '.pyc':
            out.append((arc + '/' + p.relative_to(src).as_posix(), p.read_bytes()))
    return out


def files_for(platform, version, engine, sg, dist):
    """Every file of one package: [(name under TOP, bytes, executable)]."""
    info = {'kind': 'browser', 'version': version, 'platform': platform, 'asset': ASSETS[platform]}
    index = (dist / 'index.html').read_text(encoding='utf-8')
    # A file of its own, not an inline script: the engine's Content-Security-Policy allows scripts from 'self' only.
    # A classic script in <head> runs before the app's module script (modules wait for the page to be parsed).
    js = 'window.__SIDESAVE_PACKAGE__ = %s;\n' % json.dumps(info, separators=(',', ':'))
    if '</head>' not in index:
        raise SystemExit('dist/index.html has no </head>')
    index = index.replace('</head>', '<script src="./sidesave-package.js"></script></head>', 1)

    out = [(n, b, False) for n, b in tree(engine, 'app/engine') + tree(sg / 'vendor', 'app/vendor')]
    out += [(n, b, False) for n, b in tree(dist, 'app/ui') if n != 'app/ui/index.html']
    out.append(('app/ui/index.html', index.encode('utf-8'), False))
    out.append(('app/ui/sidesave-package.js', js.encode('utf-8'), False))
    out.append(('app/launch.py', text(PKG / 'launch.py'), False))
    out.append(('app/requirements.txt', text(sg / 'requirements.txt'), False))
    out.append(('app/LICENSE', text(ROOT / 'LICENSE'), False))
    out.append(('app/NOTICE-SaveGarage', text(ROOT / 'NOTICE-SaveGarage'), False))
    out.append(('app/CREDITS.md', text(sg / 'CREDITS.md'), False))
    for name in LAUNCHERS[platform]:
        out.append((name, text(PKG / name), True))
    readme = text(PKG / ('README-%s.txt' % platform)).decode('utf-8').replace('{version}', version)
    out.append(('README.txt', readme.encode('utf-8'), False))
    return sorted(out)


def dirs_of(files):
    seen = set()
    for name, _, _ in files:
        parts = name.split('/')[:-1]
        for i in range(1, len(parts) + 1):
            seen.add('/'.join(parts[:i]))
    return sorted(seen)


def write_zip(path, files, stamp):
    """A zip that keeps the launcher executable: Unix modes in external_attr, made 'on Unix' (create_system 3), which
    macOS's Archive Utility and unzip honour."""
    date = time.gmtime(stamp)[:6]
    with zipfile.ZipFile(path, 'w', zipfile.ZIP_DEFLATED, compresslevel=9) as z:
        for d in [''] + dirs_of(files):
            zi = zipfile.ZipInfo((TOP + '/' + d).rstrip('/') + '/', date)
            zi.create_system = 3
            zi.external_attr = (0o040755 << 16) | 0x10
            z.writestr(zi, b'')
        for name, data, exe in files:
            zi = zipfile.ZipInfo(TOP + '/' + name, date)
            zi.create_system = 3
            zi.compress_type = zipfile.ZIP_DEFLATED
            zi.external_attr = (0o100755 if exe else 0o100644) << 16
            z.writestr(zi, data)


def write_tar(path, files, stamp):
    raw = io.BytesIO()
    with tarfile.open(fileobj=raw, mode='w', format=tarfile.PAX_FORMAT) as t:
        for d in [''] + dirs_of(files):
            ti = tarfile.TarInfo((TOP + '/' + d).rstrip('/'))
            ti.type, ti.mode, ti.mtime = tarfile.DIRTYPE, 0o755, stamp
            t.addfile(ti)
        for name, data, exe in files:
            ti = tarfile.TarInfo(TOP + '/' + name)
            ti.size, ti.mode, ti.mtime = len(data), 0o755 if exe else 0o644, stamp
            t.addfile(ti, io.BytesIO(data))
    with open(path, 'wb') as f, gzip.GzipFile(fileobj=f, mode='wb', mtime=stamp, compresslevel=9) as g:
        g.write(raw.getvalue())


def main():
    ap = argparse.ArgumentParser(description=__doc__.split('\n\n')[0])
    ap.add_argument('--only', choices=sorted(ASSETS))
    ap.add_argument('--sg', default=str(ROOT / 'vendor' / 'save-garage'), help="Save Garage's source (the submodule)")
    ap.add_argument('--out', default=str(ROOT / 'release'))
    a = ap.parse_args()
    sg, out, dist = Path(a.sg).resolve(), Path(a.out).resolve(), ROOT / 'dist'
    if not (sg / 'engine' / 'main.py').is_file():
        raise SystemExit('No Save Garage engine in %s: git submodule update --init (or pass --sg)' % sg)
    if not (dist / 'index.html').is_file():
        raise SystemExit('Build the app first: npm run build')
    version = json.loads((ROOT / 'package.json').read_text(encoding='utf-8'))['version']

    work = out / 'browser-build'
    if work.exists():
        shutil.rmtree(work)
    work.mkdir(parents=True)
    r = subprocess.run([sys.executable, '-I', str(ROOT / 'scripts' / 'patch-engine.py'), str(sg), str(work / 'sg')])
    if r.returncode:
        raise SystemExit('Could not patch the engine (scripts/patch-engine.py).')
    engine = work / 'sg' / 'engine'

    stamp = int((dist / 'index.html').stat().st_mtime)
    sums = []
    for platform in ([a.only] if a.only else sorted(ASSETS)):
        files = files_for(platform, version, engine, sg, dist)
        target = out / ASSETS[platform]
        (write_zip if target.suffix == '.zip' else write_tar)(target, files, stamp)
        digest = hashlib.sha256(target.read_bytes()).hexdigest()
        sums.append('%s  %s' % (digest, target.name))
        print('%s  %s (%d files, %.1f MB)' % (digest, target, len(files), target.stat().st_size / 1e6))
    shutil.rmtree(work)
    (out / 'SHA256SUMS-browser.txt').write_text('\n'.join(sums) + '\n', encoding='utf-8', newline='\n')


if __name__ == '__main__':
    main()

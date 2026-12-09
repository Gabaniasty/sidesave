"""Smoke test for a freshly built engine (scripts/build-engine.sh, and the release workflow on every OS).

Starts the engine the way the desktop app does (electron/main.cjs spawnEngine: SAVEGARAGE_DESKTOP, NO_BROWSER, a port
and a session token), waits for GET /api/state to answer 200 with that token, checks a request without the token is
refused, then asks it to quit. Runs with a throwaway HOME / data folder so nothing on the build machine is touched.

Usage: python -I scripts/engine-smoke.py <path to SidesaveEngine or SidesaveEngine.exe> [seconds]
Exit code 0 when the engine answered; 1 otherwise (the engine's output is printed).
"""
import json
import os
import secrets
import socket
import subprocess
import sys
import tempfile
import time
import urllib.error
import urllib.request


def free_port():
    with socket.socket() as s:
        s.bind(('127.0.0.1', 0))
        return s.getsockname()[1]


def get(port, path, token=None, method='GET', body=None):
    req = urllib.request.Request('http://127.0.0.1:%d%s' % (port, path), method=method, data=body)
    if token:
        req.add_header('X-SaveGarage-Token', token)
    if body is not None:
        req.add_header('Content-Type', 'application/json')
    try:
        with urllib.request.urlopen(req, timeout=3) as r:
            return r.status
    except urllib.error.HTTPError as e:
        return e.code
    except OSError:
        return 0


def main():
    exe = os.path.abspath(sys.argv[1])
    wait = float(sys.argv[2]) if len(sys.argv) > 2 else 90
    port = free_port()
    token = secrets.token_urlsafe(32)
    home = tempfile.mkdtemp(prefix='sidesave-smoke-')
    env = dict(os.environ)
    env.update({
        'SAVEGARAGE_DESKTOP': '1', 'SAVEGARAGE_NO_BROWSER': '1', 'SAVEGARAGE_PORT': str(port),
        'SAVEGARAGE_TOKEN': token, 'SAVEGARAGE_SHELL': 'smoke-test',
        'HOME': home, 'XDG_DATA_HOME': os.path.join(home, 'share'), 'XDG_CONFIG_HOME': os.path.join(home, 'config'),
        'LOCALAPPDATA': os.path.join(home, 'local'), 'APPDATA': os.path.join(home, 'roaming'),
    })
    log = open(os.path.join(home, 'engine.log'), 'w+b')
    p = subprocess.Popen([exe], env=env, stdin=subprocess.DEVNULL, stdout=log, stderr=subprocess.STDOUT)
    ok = False
    began = time.monotonic()
    try:
        while time.monotonic() - began < wait:
            if p.poll() is not None:
                print('engine exited early with code %s' % p.returncode)
                break
            if get(port, '/api/state', token) == 200:
                ok = True
                break
            time.sleep(0.5)
        if ok:
            secs = time.monotonic() - began
            refused = get(port, '/api/state')
            print('engine answered /api/state in %.1f s; without the token: HTTP %s' % (secs, refused))
            if refused == 200:
                print('the engine answered without the session token')
                ok = False
            get(port, '/api/quit', token, method='POST', body=json.dumps({}).encode())
            try:
                p.wait(10)
            except subprocess.TimeoutExpired:
                pass
    finally:
        if p.poll() is None:
            p.kill()
            p.wait(10)
        log.seek(0)
        out = log.read().decode('utf-8', 'replace')
        log.close()
    if not ok:
        print('--- engine output ---')
        print(out[-6000:])
        print('engine smoke test FAILED')
        return 1
    print('engine smoke test passed')
    return 0


if __name__ == '__main__':
    sys.exit(main())

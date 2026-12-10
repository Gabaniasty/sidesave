"""Sidesave's changes to the Save Garage engine, applied to a copy at build time (vendor/save-garage stays untouched).

Usage: python -I scripts/patch-engine.py <save-garage folder> <output folder>
Copies <save-garage>/engine to <output>/engine and applies the edits below. Each edit must match exactly once, so an
engine update that moves the code stops the build instead of shipping a half-patched engine.

1. Resume a copy at the PS5 that is already waiting in Data Transfer mode.
   After the power-button restart the PS5 shows "Preparing to transfer" and waits for this computer. When GarlicSaves'
   key service is too slow at that point, the engine used to give up, and the PS5 stayed on that screen until it was
   switched off. The transfer code already knows how to reconnect to a console in that state without a new power
   request (dt_backend.download: skipPower, "Reusing Data Transfer approval"; skipLaunch, "reusing the existing Data
   Transfer listener"). This turns that on:
   - by itself, up to RESUME_TRIES times, when a try fails after the power prompt was accepted and before any file came;
   - on request, with {"resume": true} on /api/download, for a PS5 left waiting by an earlier copy.
2. Lift the bank's extra-stack cap (see the edit at the end).
6. GarlicTransfer 0.4.25's Data Transfer fixes, in a copy of the vendor folder (see the edit at the end).
"""
import shutil
import sys
from pathlib import Path

src, out = Path(sys.argv[1]), Path(sys.argv[2])
eng = out / 'engine'
if eng.exists():
    shutil.rmtree(eng)
shutil.copytree(src / 'engine', eng, ignore=shutil.ignore_patterns('__pycache__'))
app = eng / 'app.py'
text = app.read_text(encoding='utf-8')


def edit(old, new):
    global text
    n = text.count(old)
    if n != 1:
        raise SystemExit('patch-engine: expected one match, found %d, for:\n%s' % (n, old))
    text = text.replace(old, new)


edit("def job_download(reuse=False):", "def job_download(reuse=False, resume=False):")

edit("""            'waitForSelection': True, 'reuseDownloads': reuse, 'titles': GTA_TITLES}
    for first in (True, False):
        t0 = time.monotonic()
        r = download_try(opts)""",
     """            'waitForSelection': True, 'reuseDownloads': reuse, 'titles': GTA_TITLES}
    # Sidesave: a PS5 left on "Preparing to transfer" takes a new connection without a new power request.
    if resume:
        log('Reconnecting to the PS5 waiting in Data Transfer mode (no power button needed)')
        opts.update(skipPower=True, skipLaunch=True)
    resumes = 0
    for first in [True] + [False] * (1 + RESUME_TRIES):
        t0 = time.monotonic()
        r = download_try(opts)""")

edit("""        elif again and code == 'key_rate_limited' and (refused.limit_left(KEY_LIMIT_WAIT) or 0) <= KEY_LIMIT_MAX:""",
     """        elif (r['stage'] in RESUME_STAGES and not r['files'] and resumes < RESUME_TRIES
              and code in ('key_timeout', 'console_timeout', 'download_failed') and why not in KEY_REFUSED):
            # Sidesave: the PS5 accepted the power request and now waits in Data Transfer mode: connect to it again
            # with the approval it already gave, instead of leaving it on "Preparing to transfer".
            resumes += 1
            log('The PS5 is waiting in Data Transfer mode: reconnecting without the power button (%d of %d)' % (resumes, RESUME_TRIES))
            stage('key_retry')
            opts.update(skipPower=True, skipLaunch=True)
            wait = RESUME_WAIT
        elif again and code == 'key_rate_limited' and (refused.limit_left(KEY_LIMIT_WAIT) or 0) <= KEY_LIMIT_MAX:""")

edit("""KEY_RETRY_WAIT = 5                      # seconds before the one automatic second try when the key service was too slow""",
     """KEY_RETRY_WAIT = 5                      # seconds before the one automatic second try when the key service was too slow
# Sidesave: after the power prompt was accepted, how often a failed try reconnects to the PS5 waiting in Data Transfer
# mode (no new power request), and how long it waits first so GarlicSaves' queue can drain.
RESUME_TRIES, RESUME_WAIT = 3, 15
RESUME_STAGES = ('reading_list', 'downloading')""")

edit("""                return self._send(200, {'job': start_job('download', lambda: job_download(body.get('reuse') is True))})""",
     """                return self._send(200, {'job': start_job('download', lambda: job_download(body.get('reuse') is True, body.get('resume') is True))})""")

app.write_text(text, encoding='utf-8')

# 2. No bank stack cap. Save Garage counts at most 100 extra $85,000 stacks toward the bank's limit (about $10.5M with
#    the bank's own boxes), which a PS5 has shown spending normally. The owner asked for no cap with Experimental on, so
#    the limit is only what the save can hold: free Items room for the stacks (money._new_stacks) and BANK_CEILING
#    ($999,999,999, kept: the 32-bit ledger). A bank of 3,218 stacks ($273M) made the game nearly freeze whenever it
#    paid (Save Garage issue #21); the app says so past $10.5M.
money = eng / 'money.py'
mtext = money.read_text(encoding='utf-8')
OLD_CAP = '\nSTACK_CAP = 100\n'
if mtext.count(OLD_CAP) != 1:
    raise SystemExit('patch-engine: expected one STACK_CAP = 100 in money.py')
money.write_text(mtext.replace(OLD_CAP, '\nSTACK_CAP = 10 ** 9   # Sidesave: no cap (was 100), see scripts/patch-engine.py\n'), encoding='utf-8')

# 3. Reach GarlicSaves on networks where Windows' curl fails before anything is sent.
#    Players reported never getting the sign-in code, and saves that never reached GarlicSaves. The usual causes on
#    Windows: Schannel can't reach the certificate's revocation server (antivirus web shields, some ISPs and routers):
#    curl exit 35 CRYPT_E_NO_REVOCATION_CHECK / REVOCATION_OFFLINE; a broken IPv6 route that curl tries first (exit 7 or
#    a connect timeout); or a DNS server that won't resolve garlicsaves.com (exit 6). When a request fails in one of
#    those ways, which all happen before the request reaches GarlicSaves (so a save job is never sent twice), it is
#    tried again with each fallback in turn: revocation check best-effort (the certificate itself is still fully
#    verified), then IPv4 only, then DNS over HTTPS (Cloudflare 1.1.1.1). The first that works is kept for the rest of
#    the run and written to the log. A curl too old for an option (exit 2) just skips that one.
#    Separately, the curl.exe some Windows builds ship (8.8.0) has a Schannel bug where '-w' on an https URL fails with
#    exit 43 ("A libcurl function was given a bad argument") before anything is sent, which blocked sign-in and sending
#    entirely. _run_curl catches exit 43, retries without '-w', and rebuilds the status line from the '-D -' header dump,
#    so callers are unaffected; a healthy curl never hits this path.
gar = eng / 'garlic.py'
gtext = gar.read_text(encoding='utf-8')


def gedit(old, new):
    global gtext
    n = gtext.count(old)
    if n != 1:
        raise SystemExit('patch-engine: expected one match in garlic.py, found %d, for:\n%s' % (n, old))
    gtext = gtext.replace(old, new)


gedit("""        cmd += args
        try:
            r = subprocess.run(cmd, input=''.join(c + '\\n' for c in conf).encode('utf-8'), capture_output=True,
                               timeout=timeout + 5, env=curl_env(), creationflags=NOWIN)
        except subprocess.TimeoutExpired:""",
      """        stdin = ''.join(c + '\\n' for c in conf).encode('utf-8')
        try:
            r = self._curl_fallback(cmd, args, stdin, timeout + 5)
        except subprocess.TimeoutExpired:""")

# reachable(): upstream (1.56.0) sends its User-Agent, runs curl with curl_env() and reads a 429 as "up but busy". Only
# the curl call goes through the fallbacks; a redirect (3xx) also counts as an answer, as before.
gedit("""            r = subprocess.run(cmd + [self.server + '/'], capture_output=True, timeout=15, env=curl_env(), creationflags=NOWIN)
        except Exception:
            return False""",
      """            r = self._curl_fallback(cmd, [self.server + '/'], b'', 15)
        except Exception:
            return False""")
gedit("""            self._note_limit(retry_after(headers.get('retry-after')))
            return True
        return status == 200

""",
      """            self._note_limit(retry_after(headers.get('retry-after')))
            return True
        return 200 <= status < 400

""")

gedit("""    def reachable(self):
        \"\"\"Whether GarlicSaves answers at all""",
      """    # Sidesave: fallbacks for a request that failed before reaching GarlicSaves (scripts/patch-engine.py, edit 3).
    NET_FALLBACKS = (
        ('revocation check best-effort', ['--ssl-revoke-best-effort']),
        ('IPv4 only', ['--ssl-revoke-best-effort', '-4']),
        ('DNS over HTTPS (1.1.1.1)', ['--ssl-revoke-best-effort', '-4', '--doh-url', 'https://1.1.1.1/dns-query']),
    )
    net_extra = ()           # the fallback in use for the rest of the run, once one has worked
    net_mode = 'direct'

    @staticmethod
    def _run_curl(cmd, **kw):
        \"\"\"Run curl once. The curl.exe Windows ships is sometimes 8.8.0, whose Schannel build rejects '-w' on an
        https URL with exit 43 ('A libcurl function was given a bad argument'); that one bad argument made sign-in and
        sending fail outright on those PCs. When it happens, retry without '-w' and rebuild the %{http_code} line the
        callers read from the '-D -' header dump, so nothing downstream changes.\"\"\"
        r = subprocess.run(cmd, **kw)
        if r.returncode == 43 and '-w' in cmd:
            i = cmd.index('-w')
            bare = cmd[:i] + cmd[i + 2:]
            t = subprocess.run(bare, **kw)
            if t.returncode == 0:
                m = re.search(rb'HTTP/\\S+\\s+(\\d{3})', t.stdout)
                return subprocess.CompletedProcess(bare, 0, t.stdout + b'\\n' + (m.group(1) if m else b'0'), t.stderr)
            return t
        return r

    @staticmethod
    def _before_send(r):
        \"\"\"Whether curl failed before the request reached the server: DNS (6), connect (7), TLS handshake (35), or a
        timeout while connecting (28 with curl's connect wording; a timeout mid-transfer could mean a job was sent).\"\"\"
        if r.returncode in (6, 7, 35):
            return True
        if r.returncode == 28:
            err = r.stderr.decode('utf-8', 'replace')
            return 'Connection timed out' in err or 'Resolving timed out' in err or 'Failed to connect' in err
        return False

    def _curl_fallback(self, cmd, args, stdin, timeout):
        \"\"\"Run curl (cmd + the fallback in use + args); when it fails before anything was sent, try the next
        fallbacks in turn and keep the first that works.\"\"\"
        r = self._run_curl(cmd + list(self.net_extra) + list(args), input=stdin, capture_output=True,
                           timeout=timeout, env=curl_env(), creationflags=NOWIN)
        if r.returncode == 0 or not self._before_send(r):
            return r
        first = r
        # every other way, direct included (the network may have changed since a fallback was picked)
        ways = [('direct', [])] + [(n, list(e)) for n, e in self.NET_FALLBACKS]
        for name, extra in ways:
            if extra == list(self.net_extra):
                continue
            t = self._run_curl(cmd + extra + list(args), input=stdin, capture_output=True, timeout=timeout,
                               env=curl_env(), creationflags=NOWIN)
            if t.returncode == 2:           # this curl doesn't know the option
                continue
            if t.returncode == 0 or not self._before_send(t):
                if t.returncode == 0:
                    Garlic.net_extra, Garlic.net_mode = tuple(extra), name
                    print('network: GarlicSaves answered with the fallback: %s (direct failed: curl %d %s)'
                          % (name, first.returncode, first.stderr.decode('utf-8', 'replace').strip()[:160]), flush=True)
                return t
        return first

    def reachable(self):
        \"\"\"Whether GarlicSaves answers at all""")
gar.write_text(gtext, encoding='utf-8')

# 4. /api/network also says which fallback is in use, for the app's connection check and the support report.
edit_app = app.read_text(encoding='utf-8')
OLD_NET = "                    STATE['network'] = {'ok': ok, 'proxy': bool(G.proxy)}"
if edit_app.count(OLD_NET) != 1:
    raise SystemExit('patch-engine: expected one /api/network state line in app.py')
app.write_text(edit_app.replace(OLD_NET, "                    STATE['network'] = {'ok': ok, 'proxy': bool(G.proxy), 'mode': garlic.Garlic.net_mode}"),
               encoding='utf-8')
# 5. Lock the edited saves BEFORE the player deletes the save on the PS5 (GTA 6 Unlocks 0.4.2).
#    Engine 1.56.0 encrypts the edited saves at the start of the send-back, after the player has already deleted the
#    game's saves on the PS5. When GarlicSaves goes down right then, the PS5 is left with no save and the player thinks
#    it's lost. POST /api/prepare-send runs that same encrypt step on its own (encrypt_pending, after the same backup
#    check), so the app does it first and only then asks for the delete. The send-back then finds nothing left to
#    encrypt and needs GarlicSaves only for the transfer keys, which the app checks just before the delete step.
app_text = app.read_text(encoding='utf-8')


def aedit(old, new):
    global app_text
    n = app_text.count(old)
    if n != 1:
        raise SystemExit('patch-engine: expected one match in app.py, found %d, for:\n%s' % (n, old))
    app_text = app_text.replace(old, new)


aedit("def job_upload(target=None, ipv4=False, global_ipv6=False, overwrite=False):", '''def job_prepare_send():
    """GTA 6 Unlocks: encrypt the edited saves now, before the player deletes the PS5 save (see job_upload)."""
    sess = Path(STATE['session'])
    todo = pending_encrypts(sess)
    stage('encrypting' if todo else 'preparing', encrypts=len(todo))
    if todo:
        if not backup_ready(sess, STATE['user']['id'], STATE['title'], STATE['entryId'], originals_only=True):
            raise Fail('incomplete_backup')
        encrypt_pending(sess)
    stage('preparing', slotFile=None, slotIndex=None, slotCount=None)


def job_upload(target=None, ipv4=False, global_ipv6=False, overwrite=False):''')
aedit("            if path == '/api/upload':\n                to = body.get('to')", """            if path == '/api/prepare-send':          # GTA 6 Unlocks: lock the edits before the PS5 save is deleted
                if not STATE['session'] or not STATE['readyToUpload']:
                    raise Fail('nothing_to_upload')
                return self._send(200, {'job': start_job('prepare', job_prepare_send)})
            if path == '/api/upload':
                to = body.get('to')""")
aedit("NEEDS_SIGNIN = ('/api/pair',", "NEEDS_SIGNIN = ('/api/prepare-send', '/api/pair',")
app.write_text(app_text, encoding='utf-8')

# 6. GarlicTransfer 0.4.25 (earthonion/GarlicTransfer, released 10 Dec 2026), in a copy of Save Garage's vendor folder
#    (the PS5 Data Transfer code it takes from GarlicTransfer). The build packs build/sg/vendor instead of the original.
#    - No 310 s socket timeout on the PS5's Data Transfer connections (GarlicTransfer #85): a slow send-back is no
#      longer cut off when the PS5 goes quiet for 310 s (for example while the player reads the Start Transfer screen).
#      The engine's own stall watchdog (UPLOAD_STALL: 15 min, 30 min once files stream) still ends one that truly stops.
#    - A save file name the PS5 sends that Windows can't create ("bad?name", a trailing dot) stops the copy with a clear
#      message before anything is written, the same on every system.
vend = out / 'vendor'
if vend.exists():
    shutil.rmtree(vend)
shutil.copytree(src / 'vendor', vend, ignore=shutil.ignore_patterns('__pycache__'))


def file_edit(path, old, new):
    t = path.read_text(encoding='utf-8')
    if t.count(old) != 1:
        raise SystemExit('patch-engine: expected one match, found %d in %s, for:\n%s' % (t.count(old), path.name, old))
    path.write_text(t.replace(old, new), encoding='utf-8')


NO_CUTOFF = '  # GTA 6 Unlocks: GarlicTransfer 0.4.25, no 310 s cut-off'
source = vend / 'poc' / 'dt_source.py'
file_edit(source, "def serve_data(client, oracle_host, oracle_port):\n    client.settimeout(310)",
          "def serve_data(client, oracle_host, oracle_port):\n    client.settimeout(None)" + NO_CUTOFF)
file_edit(source, "        with client:\n            client.settimeout(310)",
          "        with client:\n            client.settimeout(None)" + NO_CUTOFF)

download = vend / 'poc' / 'dt_download.py'
NAME_CHECK = (
    '        if keep and not _safe_save_name(name):\n'
    '            # GTA 6 Unlocks: GarlicTransfer 0.4.25. Windows cannot even create such a file ("bad?name"): stop with\n'
    '            # the same message on every system, before writing anything.\n'
    '            shown = "".join("?" if ord(char) < 32 else char for char in name)[:80]\n'
    '            title = next((part for part in source_path.split("/") if len(part) == 9 and part[:4] in ("PPSA", "CUSA")'
    ' and part[4:].isdigit()), "")\n'
    '            raise ValueError(f"The download contains an unsupported encrypted save filename: {shown!r}'
    '{f\' ({title})\' if title else \'\'}.")\n'
)
KEEP = '        keep = not package_only or source_path.lower().endswith(".pkg")\n'
file_edit(download, KEEP, KEEP + NAME_CHECK)
SAFE_NAME = (
    '\n\ndef _safe_save_name(name):\n'
    '    # GTA 6 Unlocks (GarlicTransfer 0.4.25, safe_save_name): a file name every system can write. No folder\n'
    '    # separators, control or Windows-reserved characters, not made of dots, no trailing dot or space, <= 200 chars.\n'
    '    import re\n'
    '    return (isinstance(name, str) and 0 < len(name) <= 200 and name not in (".", "..")\n'
    '            and not re.search(r\'[\\\\/:*?"<>|\\x00-\\x1f]\', name) and not re.search(r"[. ]$", name))\n'
)
file_edit(download, '\nimport struct\n', '\nimport struct\n' + SAFE_NAME)

print('patch-engine: engine copied and patched at', eng)

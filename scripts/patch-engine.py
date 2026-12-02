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
print('patch-engine: engine copied and patched at', eng)

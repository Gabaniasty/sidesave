import { AlertTriangle, CheckCircle2, Download, FileText, FolderOpen, Info, RefreshCw, ShieldCheck, Terminal, Wrench, X } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { cn } from '../lib/cn';
import { openMySaves } from '../lib/safety';
import { isDemo } from '../lib/sg';
import { shellLog, type NetCheck, type NetVerdict } from '../lib/shell';
import { installWords, useUpdate } from '../lib/updates';
import { Button, Spinner, Tag, type Tone } from './ui';

// Anywhere in the app can open the Help centre (a step that can't reach GarlicSaves, an error card, the watchdog).
const openers = new Set<() => void>();
export const openHelp = () => openers.forEach((f) => f());
export function onOpenHelp(f: () => void) {
  openers.add(f);
  return () => void openers.delete(f);
}

const TONE: Record<NetVerdict['status'], Tone> = { fine: 'ok', fixed: 'ok', warn: 'warn', bad: 'bad', info: 'neutral' };
const WORD: Record<NetVerdict['status'], string> = { fine: 'Fine', fixed: 'Fixed for you', warn: 'Needs a fix', bad: 'Blocked', info: 'Check by hand' };

/** What the demo shows (no desktop shell in a browser). */
const DEMO: NetCheck = {
  at: new Date().toISOString(),
  ms: 1800,
  garlic: { ok: true, mode: 'revocation check best-effort', tries: [] },
  dns: { v4: ['104.21.33.98'], v6: [] },
  windows: null,
  verdict: [
    { id: 'garlic', status: 'fixed', title: 'GarlicSaves answers', detail: 'The usual way failed (Windows couldn’t check the site’s certificate), so the app uses “revocation check best-effort” instead. Nothing to do.' },
    { id: 'ipv6', status: 'warn', title: 'IPv6 is off on Wi-Fi', detail: 'Some routers need it for the PS5 transfer. The fix turns it on for that adapter.', fix: true },
    { id: 'profile', status: 'warn', title: 'Your Wi-Fi is set to Public', detail: 'On a Public network Windows hides this PC from other devices. Private is the setup recommended for a transfer. The fix sets this network to Private.', fix: true },
    { id: 'firewall', status: 'bad', title: 'The firewall rule doesn’t cover this network', detail: 'Windows treats this network as Public, where the PS5 can’t connect back to this PC. The fix allows the save engine on your local network only.', fix: true },
  ],
};

/** Runs the connection check (shared by the Help centre and setup step 1). */
export function useNetCheck(auto: boolean) {
  const [check, setCheck] = useState<NetCheck | null>(null);
  const [running, setRunning] = useState(false);
  const [fixing, setFixing] = useState(false);
  const [fixNote, setFixNote] = useState<{ tone: Tone; text: string } | null>(null);
  const api = window.sidesave;

  const run = useCallback(async () => {
    setRunning(true);
    try {
      if (api?.netCheck) setCheck(await api.netCheck());
      else {
        await new Promise((r) => setTimeout(r, 1400));
        setCheck(isDemo() ? DEMO : { ...DEMO, verdict: [{ id: 'garlic', status: 'warn', title: 'Only the desktop app can check', detail: 'Open GTA 6 Unlocks itself to test GarlicSaves, IPv6 and the firewall.' }] });
      }
    } catch {
      setCheck(null);
    } finally {
      setRunning(false);
    }
  }, [api]);

  const fix = useCallback(async () => {
    setFixing(true);
    setFixNote(null);
    try {
      if (!api?.netFix) {
        await new Promise((r) => setTimeout(r, 1500));
        setCheck((c) => c && { ...c, verdict: c.verdict.map((v) => (v.fix ? { ...v, status: 'fine' as const, title: v.title.replace(/is off|doesn’t cover this network/, 'fixed').replace('is set to Public', 'is set to Private'), fix: false } : v)) });
        setFixNote({ tone: 'ok', text: 'Done. (Demo: nothing on this PC was changed.)' });
        return;
      }
      const r = await api.netFix();
      const hint = r.check?.fixHint;
      if (r.declined) setFixNote({ tone: 'warn', text: [hint?.declined ?? 'Windows’ permission prompt was declined, so nothing changed. You can try again any time.', ...r.steps].join(' · ') });
      else setFixNote({ tone: r.ok ? 'ok' : 'warn', text: r.steps.length ? r.steps.join(' · ') : hint ? 'The fix didn’t report back. Check again to see where things stand.' : 'Windows didn’t report back. Check again to see where things stand.' });
      if (r.check) setCheck(r.check);
    } catch {
      setFixNote({ tone: 'bad', text: 'The fix couldn’t run.' });
    } finally {
      setFixing(false);
    }
  }, [api]);

  useEffect(() => {
    if (auto) void run();
  }, [auto, run]);
  return { check, running, run, fix, fixing, fixNote };
}

/** The connection check's result as a list, with the fix (and exactly what it changes) when one is needed. */
export function NetChecklist({ net }: { net: ReturnType<typeof useNetCheck> }) {
  const { check, running, run, fix, fixing, fixNote } = net;
  const fixes = check?.verdict.filter((v) => v.fix) ?? [];
  // Problems first, each with its why; then the fix; then what's fine, one line each (the why is in the tooltip).
  // info: what the browser version can't check itself, with how to check it by hand.
  const problems = check?.verdict.filter((v) => v.status === 'bad' || v.status === 'warn' || v.status === 'info') ?? [];
  const fine = check?.verdict.filter((v) => v.status === 'fine' || v.status === 'fixed') ?? [];
  return (
    <div className="flex flex-col gap-2.5">
      {running && !check ? (
        <ul className="flex flex-col gap-2">
          {[0, 1, 2].map((i) => (
            <li key={i} className="flex items-center gap-3 rounded-2xl bg-tint/[0.045] px-4 py-3">
              <span className="skel size-8 rounded-full" />
              <div className="flex flex-1 flex-col gap-2">
                <span className="skel h-3.5 w-2/5" />
                <span className="skel h-3 w-3/4" />
              </div>
            </li>
          ))}
        </ul>
      ) : (
        problems.length > 0 && (
          <ul className="flex flex-col gap-2">
            {problems.map((v, i) => (
              <motion.li
                key={v.id}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: i * 0.07, duration: 0.3 }}
                className="flex items-start gap-3 rounded-2xl bg-tint/[0.045] px-4 py-[clamp(8px,1.4vh,12px)]"
              >
                <span className={cn('mt-0.5 grid size-8 shrink-0 place-items-center rounded-full', v.status === 'bad' ? 'bg-bad-soft text-bad' : v.status === 'info' ? 'bg-tint/[0.07] text-muted-foreground' : 'bg-warn-soft text-warn')}>
                  {v.status === 'info' ? <Info className="size-4" /> : <AlertTriangle className="size-4" />}
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
                    <span className="text-[14.5px] font-semibold">{v.title}</span>
                    <Tag tone={TONE[v.status]}>{WORD[v.status]}</Tag>
                  </div>
                  <p className="mt-0.5 text-[13px] leading-snug text-muted-foreground">{v.detail}</p>
                </div>
              </motion.li>
            ))}
          </ul>
        )
      )}
      {fixes.length > 0 && (
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-2xl border border-line-strong px-4 py-3">
          <Button onClick={() => void fix()} disabled={fixing}>
            {fixing ? <Spinner className="size-4" /> : <Wrench />}
            {fixing ? (check?.fixHint?.waiting ?? 'Waiting for Windows…') : fixes.length > 1 ? `Fix ${fixes.length === 2 ? 'both' : 'all'}` : 'Fix it'}
          </Button>
          <span className="flex min-w-[220px] flex-1 items-start gap-2 text-[12.5px] leading-snug text-muted-foreground">
            <ShieldCheck className="mt-px size-4 shrink-0 text-sun" />
            <span>
              Changes only what’s listed above
              {fixes.some((v) => v.id === 'firewall') && !check?.fixHint ? ' (the firewall rule covers your local network only)' : ''}. {check?.fixHint?.note ?? 'Windows asks first: choose “Yes”.'}
            </span>
          </span>
        </div>
      )}
      {fine.length > 0 && (
        <ul className="flex flex-wrap gap-1.5" aria-label="Working">
          {fine.map((v, i) => (
            <motion.li
              key={v.id}
              initial={{ opacity: 0, scale: 0.96 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ delay: 0.1 + i * 0.05, duration: 0.25 }}
              title={v.detail}
              className="flex h-8 max-w-full items-center gap-2 rounded-full bg-tint/[0.05] pr-3 pl-2 text-[13px]"
            >
              <CheckCircle2 className="size-4 shrink-0 text-ok" />
              <span className="truncate font-medium">{v.title}</span>
              {v.status === 'fixed' && <span className="shrink-0 text-[11.5px] text-ok">fixed for you</span>}
            </motion.li>
          ))}
        </ul>
      )}
      <AnimatePresence>
        {fixNote && (
          <motion.p initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className={cn('rounded-2xl px-4 py-3 text-[13.5px]', fixNote.tone === 'ok' ? 'bg-ok-soft text-ok' : fixNote.tone === 'bad' ? 'bg-bad-soft text-bad' : 'bg-warn-soft text-warn')}>
            {fixNote.text}
          </motion.p>
        )}
      </AnimatePresence>
      <div className="flex items-center gap-3 text-[12.5px] text-muted-foreground">
        <Button variant="ghost" size="sm" onClick={() => void run()} disabled={running}>
          <RefreshCw className={cn(running && 'animate-spin')} />
          {running ? 'Checking…' : 'Check again'}
        </Button>
        {check && !running && <span>Checked in {(check.ms / 1000).toFixed(1)} s</span>}
      </div>
    </div>
  );
}

/**
 * The Help centre: is everything fine (the connection check, with its one-click fix), what probably went wrong (read
 * from the logs), the support report to send, the logs themselves, and updates that couldn't get through.
 */
export function HelpCenter({ open, onClose, onLogs }: { open: boolean; onClose: () => void; onLogs: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const net = useNetCheck(open);
  const update = useUpdate();
  const api = window.sidesave;
  const [findings, setFindings] = useState<string[] | null>(null);
  const [reading, setReading] = useState(false);
  const [saved, setSaved] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) {
      d.showModal();
      shellLog('help', 'opened the Help centre');
    }
    if (!open && d.open) d.close();
  }, [open]);

  const read = async () => {
    setReading(true);
    try {
      setFindings(api?.reportFindings ? await api.reportFindings() : ['Demo: the desktop app reads its logs here and lists what probably went wrong.']);
    } finally {
      setReading(false);
    }
  };
  const save = async () => {
    setSaving(true);
    try {
      const p = api?.saveReport ? await api.saveReport() : null;
      if (p) setSaved(p);
    } finally {
      setSaving(false);
    }
  };

  return (
    <dialog
      ref={ref}
      onClose={onClose}
      onClick={(e) => e.target === ref.current && onClose()}
      className="no-drag m-auto max-h-[min(860px,calc(100vh-40px))] w-[min(760px,calc(100vw-32px))] overflow-hidden rounded-[20px] border border-line bg-panel p-0 text-foreground shadow-[var(--lift-2)] backdrop:bg-[rgb(16_24_40/0.45)] backdrop:backdrop-blur-sm"
    >
      <div className="flex max-h-[inherit] flex-col">
        <header className="flex items-start justify-between gap-4 px-7 pt-7 pb-4">
          <div className="flex flex-col gap-1.5">
            <span className="eyebrow text-muted-foreground">Help</span>
            <h2 className="text-[26px] leading-tight">Is everything fine?</h2>
            <p className="text-[14px] text-muted-foreground">The app checks GarlicSaves, IPv6 and the firewall, fixes what it can, and keeps a log of everything.</p>
          </div>
          <button type="button" onClick={onClose} aria-label="Close" className="grid size-10 shrink-0 place-items-center rounded-full text-muted-foreground hover:bg-tint/[0.07] hover:text-foreground">
            <X className="size-5" />
          </button>
        </header>
        <div className="flex min-h-0 flex-col gap-7 overflow-y-auto px-7 pb-7">
          <section className="flex flex-col gap-3">
            <h3 className="text-[15px]">Connection</h3>
            <NetChecklist net={net} />
          </section>

          {(update.state === 'failed' || update.state === 'ready') && (
            <section className="flex flex-col gap-3">
              <h3 className="text-[15px]">Update</h3>
              <UpdateFixes />
            </section>
          )}

          <section className="flex flex-col gap-3">
            <h3 className="text-[15px]">GarlicSaves went down? Your saves are safe</h3>
            <p className="text-[13.5px] leading-relaxed text-muted-foreground">
              Every copy keeps all your saves on this computer, exactly as they came off your PS5, plus your edits. If sending stopped after you deleted the
              save on your PS5, nothing is lost: open My saves and press Send again when GarlicSaves is back, or put all your original saves back. No need to
              copy again.
            </p>
            <div className="flex flex-wrap gap-2">
              <Button
                onClick={() => {
                  onClose();
                  openMySaves();
                }}
              >
                <ShieldCheck />
                My saves
              </Button>
              {api?.openSavesFolder && (
                <Button variant="ghost" onClick={() => api.openSavesFolder?.()}>
                  <FolderOpen />
                  Saves folder
                </Button>
              )}
            </div>
          </section>

          <section className="flex flex-col gap-3">
            <h3 className="text-[15px]">Something went wrong?</h3>
            <p className="text-[13.5px] leading-relaxed text-muted-foreground">
              Save a report and send it to the developer. It says what probably went wrong and has the logs: no passwords, keys or e-mail addresses.
            </p>
            <div className="flex flex-wrap gap-2">
              <Button onClick={() => void save()} disabled={saving}>
                {saving ? <Spinner className="size-4" /> : <FileText />}
                Save a report for support
              </Button>
              <Button variant="secondary" onClick={() => void read()} disabled={reading}>
                {reading ? <Spinner className="size-4" /> : <AlertTriangle />}
                What probably went wrong?
              </Button>
              <Button variant="ghost" onClick={onLogs}>
                <Terminal />
                Live logs
              </Button>
              {api?.openLogFolder && (
                <Button variant="ghost" onClick={() => api.openLogFolder?.()}>
                  <FolderOpen />
                  Log folder
                </Button>
              )}
            </div>
            {saved && <p className="rounded-2xl bg-ok-soft px-4 py-3 text-[13px] text-ok">Saved to {saved}. It’s selected in File Explorer, ready to send.</p>}
            {findings && (
              <ol className="flex list-decimal flex-col gap-1.5 rounded-2xl bg-tint/[0.045] py-3 pr-4 pl-9 text-[13.5px] leading-relaxed">
                {findings.map((f, i) => (
                  <li key={i}>{f}</li>
                ))}
              </ol>
            )}
          </section>
        </div>
      </div>
    </dialog>
  );
}

/** When an update couldn't download or install: what happened and the ways round it. */
export function UpdateFixes() {
  const u = useUpdate();
  const api = window.sidesave;
  if (u.state === 'ready')
    return (
      <div className="flex flex-col gap-3 rounded-2xl bg-tint/[0.045] p-4">
        <p className="text-[13.5px] leading-relaxed">
          Version {u.version} is downloaded.{' '}
          {u.retry ? installWords(u).helpRetry : installWords(u).helpReady}
        </p>
        <div className="flex flex-wrap gap-2">
          <Button onClick={() => api?.restartToUpdate()}>
            <RefreshCw />
            Restart and install
          </Button>
          {u.retry && (
            <Button variant="secondary" onClick={() => void api?.runInstaller?.()}>
              <Download />
              Run the installer myself
            </Button>
          )}
        </div>
      </div>
    );
  if (u.state !== 'failed') return null;
  const download = () => (api?.manualUpdate ? api.manualUpdate() : window.open(u.manualUrl ?? 'https://github.com/Gabaniasty/sidesave/releases/latest', '_blank', 'noopener'));
  // manual: this copy never updates itself (a Mac app outside Apple's developer program, the browser version): just
  // the download.
  if (u.kind === 'manual')
    return (
      <div className="flex flex-col gap-3 rounded-2xl bg-select-soft p-4">
        <p className="text-[13.5px] leading-relaxed">
          <span className="font-semibold">Version {u.version} is out.</span> {u.reason}
        </p>
        <div className="flex flex-wrap gap-2">
          <Button onClick={download}>
            <Download />
            Download it
          </Button>
        </div>
      </div>
    );
  return (
    <div className="flex flex-col gap-3 rounded-2xl bg-warn-soft p-4">
      <p className="text-[13.5px] leading-relaxed">
        <span className="font-semibold">Version {u.version} couldn’t {u.kind === 'install' ? 'install' : 'download'}.</span> {u.reason}
      </p>
      <div className="flex flex-wrap gap-2">
        {u.kind === 'install' && u.canRun ? (
          <Button onClick={() => void api?.runInstaller?.()}>
            <Download />
            Run the installer
          </Button>
        ) : (
          <Button onClick={() => api?.retryUpdate?.()}>
            <RefreshCw />
            Try again
          </Button>
        )}
        <Button variant="secondary" onClick={download}>
          <Download />
          Download it myself
        </Button>
      </div>
    </div>
  );
}

import { Check, Copy, FolderOpen, RotateCw, Save, X } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { packageInfo } from '../lib/browserShell';
import { useEngine } from '../lib/engine';
import { errorText } from '../lib/sg';
import { APP_NAME } from './layout';
import { Button } from './ui';

type LogData = { appVersion: string; dir: string; platform: string; current: string; previous: string };

/**
 * The Logs console: the save engine's output, live while the window is open, so you can see what's working and what
 * failed — and, when someone hits an error, read it and send it. A header lists the versions and the PS5, the body
 * shows this run's log (or the previous run's), and the buttons copy it, save it to a file, or open the logs folder.
 * The log is read through the desktop shell (window.sidesave); in a plain browser (dev) that isn't there, so it says so.
 */
export function LogConsole({ open, onClose }: { open: boolean; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const bodyRef = useRef<HTMLPreElement>(null);
  const { state } = useEngine();
  const api = typeof window !== 'undefined' ? window.sidesave : undefined;
  const job = state?.job;
  const jobError = job?.status === 'error' ? errorText(job.error?.code, job.error?.detail, job.log) : null;
  const [data, setData] = useState<LogData | null>(null);
  const [which, setWhich] = useState<'current' | 'previous'>('current');
  const [copied, setCopied] = useState(false);
  const [saved, setSaved] = useState<string | null>(null);

  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);

  const load = useCallback(async () => {
    if (!api?.readLog) return;
    try {
      setData(await api.readLog());
    } catch {
      /* the shell didn't answer; the last text stays */
    }
  }, [api]);

  // Poll while open so it reads like a live console; stop when closed.
  useEffect(() => {
    if (!open) return;
    void load();
    const t = setInterval(() => void load(), 1500);
    return () => clearInterval(t);
  }, [open, load]);

  const text = data ? (which === 'current' ? data.current : data.previous) : '';

  // Keep the newest lines in view while watching this run, unless the user has scrolled up to read.
  useEffect(() => {
    const el = bodyRef.current;
    if (!el || which !== 'current') return;
    const atBottom = el.scrollHeight - el.scrollTop - el.clientHeight < 60;
    if (atBottom) el.scrollTop = el.scrollHeight;
  }, [text, which]);

  const diag = data
    ? [
        `${APP_NAME} ${data.appVersion}`,
        `Engine ${state?.version ?? '—'}`,
        `PS5 ${state?.console ? `${state.console.name || 'PS5'} (${state.console.host})` : 'not connected'}`,
        data.platform,
      ]
    : [];

  const copy = async () => {
    const payload = [...diag, '', `=== ${which === 'current' ? 'this run' : 'previous run'} ===`, text || '(empty)'].join('\n');
    try {
      await navigator.clipboard.writeText(payload);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      /* clipboard blocked */
    }
  };

  const save = async () => {
    if (!api?.saveLog) return;
    const p = await api.saveLog();
    if (p) {
      setSaved(p);
      setTimeout(() => setSaved(null), 4000);
    }
  };

  return (
    <dialog
      ref={ref}
      onClose={onClose}
      aria-labelledby="logs-title"
      className="m-auto w-[min(900px,calc(100vw-32px))] rounded-2xl border border-line bg-surface p-0 text-ink backdrop:bg-black/50"
    >
      <div className="flex max-h-[85vh] flex-col">
        <header className="flex items-center justify-between border-b border-line px-6 py-4">
          <div className="flex min-w-0 flex-col">
            <h2 id="logs-title" className="text-[17px] font-semibold">
              Logs
            </h2>
            <p className="text-[12.5px] text-muted-foreground">What the save engine is doing. Hit an error? Copy this and send it.</p>
          </div>
          <button type="button" aria-label="Close" onClick={onClose} className="grid size-8 place-items-center rounded-md text-muted-foreground hover:bg-subtle hover:text-ink">
            <X className="size-4" />
          </button>
        </header>

        {diag.length > 0 && (
          <div className="flex flex-wrap gap-x-4 gap-y-1 border-b border-line px-6 py-2.5 font-mono text-[11.5px] text-muted-foreground">
            {diag.map((d) => (
              <span key={d}>{d}</span>
            ))}
          </div>
        )}

        <div className="flex items-center justify-between gap-3 px-6 py-3">
          <div className="flex items-center gap-1 rounded-lg bg-tint/[0.05] p-1 text-[12.5px]">
            <TabBtn on={which === 'current'} onClick={() => setWhich('current')}>
              This run
            </TabBtn>
            <TabBtn on={which === 'previous'} onClick={() => setWhich('previous')} disabled={!data?.previous}>
              Previous run
            </TabBtn>
          </div>
          <div className="flex items-center gap-2">
            <Button variant="secondary" size="sm" onClick={copy} disabled={!text}>
              {copied ? <Check className="size-4 text-ok" /> : <Copy className="size-4" />}
              {copied ? 'Copied' : 'Copy'}
            </Button>
            {api?.saveLog && (
              <Button variant="secondary" size="sm" onClick={save}>
                <Save className="size-4" />
                Save to file
              </Button>
            )}
            {api?.openLogFolder && (
              <Button variant="secondary" size="sm" onClick={() => api.openLogFolder?.()}>
                <FolderOpen className="size-4" />
                Open folder
              </Button>
            )}
            <Button variant="secondary" size="sm" onClick={() => void load()} aria-label="Refresh">
              <RotateCw className="size-4" />
            </Button>
          </div>
        </div>

        {jobError && (
          <div className="mx-6 mb-3 rounded-xl bg-bad-soft px-4 py-3 text-[13px] leading-relaxed text-bad">
            <span className="font-medium">Last error: </span>
            {jobError}
          </div>
        )}

        <pre
          ref={bodyRef}
          className="mx-6 mb-3 min-h-[240px] flex-1 overflow-auto rounded-xl border border-line bg-black/30 p-4 font-mono text-[12px] leading-relaxed whitespace-pre-wrap text-foreground/90"
        >
          {!api?.readLog
            ? packageInfo()
              ? 'In the browser version the save engine writes its log in the Terminal window that runs GTA 6 Unlocks. Copy it from there.'
              : 'The log is read by the desktop app. Open GTA 6 Unlocks itself to see it (this is the browser preview).'
            : text || 'No log yet for this run.'}
        </pre>

        <footer className="flex items-center justify-between gap-3 border-t border-line px-6 py-3 text-[12px] text-muted-foreground">
          <span className="truncate">{saved ? `Saved to ${saved}` : data ? `Every edit and error saves automatically in ${data.dir} (open it below)` : ''}</span>
          <Button variant="secondary" size="sm" onClick={onClose}>
            Close
          </Button>
        </footer>
      </div>
    </dialog>
  );
}

function TabBtn({ on, onClick, disabled, children }: { on: boolean; onClick: () => void; disabled?: boolean; children: React.ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className={
        'rounded-md px-2.5 py-1 transition-colors ' +
        (on ? 'bg-tint/[0.09] font-medium text-foreground' : disabled ? 'text-muted-foreground/40' : 'text-muted-foreground hover:text-foreground')
      }
    >
      {children}
    </button>
  );
}

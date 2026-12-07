/**
 * The app's safety net ("security state"). Watches for anything stuck or broken and recovers, or at least says so and
 * points at the way out, the moment it happens:
 *  - the save engine stopped: the desktop shell restarts it (electron/main.cjs, recoverEngine) and a banner says so;
 *  - the engine stopped answering the page: the banner says it's reconnecting, and the page keeps asking;
 *  - a task with no progress at all (same stage, no new log line, no files moving, no change at GarlicSaves) for longer
 *    than that stage ever needs: written to the log and shown, with the Help centre one click away;
 *  - any error inside the page: written to logs\app.log, so the support report has it.
 * Every step lands in logs\app.log as a [page:watchdog] line.
 */
import { AlertTriangle, LifeBuoy, RotateCw } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { Component, useEffect, useRef, useState, type ReactNode } from 'react';
import { toast } from 'sonner';
import { openHelp } from '../components/HelpCenter';
import { useEngine } from './engine';
import { isDemo, stageText } from './sg';
import { shellLog } from './shell';

// Stages that wait on the player (a button on the PS5, a choice): never "stuck".
const PLAYER_WAITS = new Set(['need_power', 'pair_waiting_console', 'waiting_console', 'console_connected', 'choose_account', 'ready', 'ready_to_upload', 'uploaded', 'paired']);
// How long a stage may show no sign of life at all before the watchdog speaks (seconds).
const QUIET_LIMIT: Record<string, number> = { downloading: 180, transferring: 180, encrypting: 900, decrypting: 900, key_rate_wait: 600 };
const DEFAULT_LIMIT = 300;

let pageErrorsWired = false;
function wirePageErrors() {
  if (pageErrorsWired) return;
  pageErrorsWired = true;
  window.addEventListener('error', (e) => shellLog('error', String(e.message), { at: `${e.filename}:${e.lineno}` }));
  window.addEventListener('unhandledrejection', (e) => shellLog('error', 'unhandled rejection', String((e.reason && (e.reason.stack || e.reason.message)) || e.reason)));
}

export function useWatchdog() {
  const { state, offline } = useEngine();
  const [engine, setEngine] = useState<'ok' | 'restarting' | 'reconnecting'>('ok');
  const seenState = useRef(false);
  if (state) seenState.current = true;

  useEffect(() => {
    wirePageErrors();
    return window.sidesave?.onEngine?.((s) => {
      if (s.state === 'restarting') {
        setEngine('restarting');
        shellLog('watchdog', 'engine stopped; the shell is restarting it', { code: s.code });
      } else {
        setEngine('ok');
        if (s.restarted) toast.success('The save engine is back', { description: 'It stopped for a moment and was restarted. Your saves are safe.' });
      }
    });
  }, []);

  // The engine stopped answering after it had been running: say so after a few seconds (a blip is ignored).
  useEffect(() => {
    if (!offline || !seenState.current || isDemo()) {
      if (engine === 'reconnecting') setEngine('ok');
      return;
    }
    const t = setTimeout(() => {
      setEngine((e) => (e === 'ok' ? 'reconnecting' : e));
      shellLog('watchdog', 'the engine stopped answering the page');
    }, 4000);
    return () => clearTimeout(t);
  }, [offline, engine]);

  // A task that shows no sign of life.
  const job = state?.job;
  const sig = job && job.status === 'running' ? JSON.stringify([job.id, job.stage, (job.log ?? []).length, job.progress, job.wait, (job as { crypto?: unknown }).crypto]) : null;
  const since = useRef<{ sig: string | null; at: number; warned: boolean }>({ sig: null, at: Date.now(), warned: false });
  if (since.current.sig !== sig) since.current = { sig, at: Date.now(), warned: false };
  useEffect(() => {
    if (!job || job.status !== 'running' || PLAYER_WAITS.has(job.stage)) return;
    const limit = (QUIET_LIMIT[job.stage] ?? DEFAULT_LIMIT) * 1000;
    const t = setInterval(() => {
      const s = since.current;
      if (s.warned || Date.now() - s.at < limit) return;
      s.warned = true;
      const mins = Math.round((Date.now() - s.at) / 60000);
      shellLog('watchdog', `no progress for ${mins} min at "${job.stage}"`, { kind: job.kind, id: job.id });
      toast.warning('This is taking longer than usual', {
        description: `“${stageText(job.stage)}” hasn’t moved for ${mins} minutes. It may still finish; GarlicSaves can be slow. If it doesn’t, stop it and try again. Your saves are safe.`,
        duration: 20000,
        action: { label: 'Help', onClick: () => openHelp() },
      });
    }, 5000);
    return () => clearInterval(t);
  }, [job?.id, job?.stage, job?.status]); // eslint-disable-line react-hooks/exhaustive-deps

  return engine;
}

/** The banner across the top while the engine is being restarted or reconnected. */
export function RecoveryBanner({ engine }: { engine: 'ok' | 'restarting' | 'reconnecting' }) {
  return (
    <AnimatePresence>
      {engine !== 'ok' && (
        <motion.div
          initial={{ y: -40, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          exit={{ y: -40, opacity: 0 }}
          className="no-drag fixed top-3 left-1/2 z-[60] flex -translate-x-1/2 items-center gap-3 rounded-full bg-warn-soft px-4 py-2 text-[13px] font-semibold text-warn shadow-[var(--lift-2)] backdrop-blur-xl"
          role="status"
        >
          <RotateCw className="size-4 animate-spin" />
          {engine === 'restarting' ? 'The save engine stopped. Restarting it… your saves are safe.' : 'Reconnecting to the save engine…'}
          <button type="button" onClick={openHelp} className="ml-1 grid size-7 place-items-center rounded-full hover:bg-tint/10" aria-label="Help">
            <LifeBuoy className="size-4" />
          </button>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

/** Last line of defence: a screen that crashed shows a way back instead of a blank window. Logged for support. */
export class AppBoundary extends Component<{ children: ReactNode }, { error: Error | null }> {
  state = { error: null as Error | null };
  static getDerivedStateFromError(error: Error) {
    return { error };
  }
  componentDidCatch(error: Error, info: { componentStack?: string | null }) {
    shellLog('error', `screen crashed: ${error.message}`, String(info.componentStack ?? '').slice(0, 1500));
  }
  render() {
    if (!this.state.error) return this.props.children;
    return (
      <div className="drag grid h-full place-items-center bg-background p-8 text-foreground">
        <div className="no-drag flex max-w-[520px] flex-col items-start gap-4">
          <AlertTriangle className="size-8 text-warn" />
          <h1 className="display text-[30px]">That screen hit a snag</h1>
          <p className="text-[15px] leading-relaxed text-muted-foreground">
            Nothing was lost: your saves, backups and picks are kept. Go back and carry on; if it happens again, save a report from Help and send it.
          </p>
          <p className="rounded-xl bg-tint/[0.05] px-3 py-2 font-mono text-[12px] text-muted-foreground">{this.state.error.message}</p>
          <div className="flex gap-2">
            <button type="button" onClick={() => this.setState({ error: null })} className="h-11 rounded-[14px] bg-primary px-5 font-heading font-bold text-primary-foreground">
              Go back
            </button>
            <button type="button" onClick={() => location.reload()} className="h-11 rounded-[14px] border border-line-strong px-5 font-semibold">
              Reload the app
            </button>
          </div>
        </div>
      </div>
    );
  }
}

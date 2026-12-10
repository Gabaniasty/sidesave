import { motion } from 'motion/react';
import { useEffect, useState } from 'react';
import { cn } from '../lib/cn';
import { errorText, slotTitle, stageText, type Job } from '../lib/sg';
import { CountUp } from './stats';
import { Spinner } from './ui';

type LogEntry = { t?: number; m?: string };

const asEntries = (log: unknown[] | undefined): LogEntry[] =>
  (log ?? []).map((x) => (typeof x === 'string' ? { m: x } : ((x ?? {}) as LogEntry)));

/** When the engine logged "stage: <s>" last (epoch seconds), so elapsed time is real, not guessed. */
function stageStart(entries: LogEntry[], stage: string): number | null {
  for (let i = entries.length - 1; i >= 0; i--) if (entries[i].m === `stage: ${stage}` && entries[i].t) return entries[i].t!;
  return null;
}

/** Each save's unlock status from the engine's "decrypt <file>: <status>" lines. */
function decryptProgress(entries: LogEntry[]) {
  const status = new Map<string, string>();
  let current: string | null = null;
  for (const e of entries) {
    const m = e.m?.match(/^decrypt (\S+): (.+)$/);
    if (!m) continue;
    status.set(m[1], m[2]);
    current = m[1];
  }
  const done = [...status.values()].filter((s) => /^done/.test(s)).length;
  const now = current && !/^done/.test(status.get(current) ?? '') ? current : null;
  return { done, now, nowStatus: now ? status.get(now) : null };
}

const clock = (secs: number) => `${Math.floor(secs / 60)}:${String(Math.floor(secs % 60)).padStart(2, '0')}`;

const friendly = (status: string | null | undefined) =>
  status === 'queued' ? 'waiting in GarlicSaves’ queue' : status === 'running' ? 'being unlocked' : status ?? '';

type Crypto = { op?: string; service?: 'garlic' | 'backup' | 'both' | string; status?: string; position?: number | null; eta?: number | null; elapsed?: number | null };

/** One save's lock/unlock job at GarlicSaves, in plain words. */
function cryptoWords(c: Crypto): { text: string; tone: 'work' | 'wait' | 'busy' } {
  const backup = c.service === 'backup' ? ' (backup service)' : c.service === 'both' ? ' (GarlicSaves and the backup)' : '';
  switch (c.status) {
    case 'sending':
      return { text: `Sending to GarlicSaves${backup}`, tone: 'work' };
    case 'queued': {
      const where = typeof c.position === 'number' ? ` · number ${c.position}` : '';
      const eta = typeof c.eta === 'number' && c.eta > 0 ? ` · about ${c.eta < 90 ? `${Math.round(c.eta)} s` : `${Math.round(c.eta / 60)} min`}` : '';
      return { text: `Waiting in GarlicSaves’ queue${where}${eta}${backup}`, tone: (c.elapsed ?? 0) > 60 ? 'busy' : 'wait' };
    }
    case 'running':
      return { text: `${c.op === 'decrypt' ? 'Being unlocked' : c.op === 'resign' ? 'Being re-signed' : 'Being locked to your account'}${backup}`, tone: 'work' };
    case 'downloading':
      return { text: 'Coming back from GarlicSaves', tone: 'work' };
    default:
      return { text: (c.status ?? 'Working').replace(/_/g, ' ') + backup, tone: 'work' };
  }
}

/**
 * The engine's running task, honestly: the route of its stages (done, now, next), and for the current one only what
 * the engine really reports — files moved, each save's place at GarlicSaves (sending, queued with its number and
 * wait when GarlicSaves gives them, being worked on), how long it has taken. No made-up percentage: a stage with no
 * numbers shows a moving route line and the real clock instead (v0.2.x showed a fixed 38% while GarlicSaves queued).
 */
export function JobLine({ job, stages }: { job: Job | null | undefined; stages: string[] }) {
  const [, tick] = useState(0);
  const running = job?.status === 'running';
  useEffect(() => {
    if (!running) return;
    const t = setInterval(() => tick((n) => n + 1), 1000);
    return () => clearInterval(t);
  }, [running]);
  if (!job) return null;

  const entries = asEntries(job.log);
  const at = stages.indexOf(job.stage);
  const p = job.progress;
  const ratio = p && typeof p.files === 'number' && typeof p.total === 'number' && p.total > 0 ? Math.min(1, p.files / p.total) : null;
  const dec = job.stage === 'decrypting' ? decryptProgress(entries) : null;
  const crypto = Object.entries(((job as { crypto?: Record<string, Crypto> }).crypto ?? {}) as Record<string, Crypto>);
  const started = running && job.stage ? stageStart(entries, job.stage) : null;
  const elapsed = started ? Math.max(0, Date.now() / 1000 - started) : null;
  const failed = job.status === 'error';
  const done = job.status === 'done';
  const queuedLong = crypto.some(([, c]) => c.status === 'queued' && (c.elapsed ?? 0) > 60);
  const queuedVeryLong = crypto.some(([, c]) => c.status === 'queued' && (c.elapsed ?? 0) > 300);

  return (
    <div className="flex flex-col gap-5" aria-live="polite">
      {/* Where we are: the stage in words, the real clock, and a percentage only when the engine counts files. */}
      <div className="flex items-end justify-between gap-4">
        <div className="flex min-w-0 flex-col gap-1">
          <span className={cn('eyebrow', failed ? 'text-bad' : done ? 'text-ok' : 'text-sun')}>
            {done ? 'Done' : failed ? 'Stopped' : `Step ${Math.max(1, at + 1)} of ${stages.length}`}
          </span>
          <span className="truncate font-heading text-[19px] font-bold [font-stretch:112%]">{stageText(job.stage)}</span>
        </div>
        <div className="flex shrink-0 items-baseline gap-3">
          {elapsed !== null && <span className="tabular font-mono text-[13px] text-muted-foreground">{clock(elapsed)}</span>}
          {ratio !== null && running && (
            <span className="display text-[30px]">
              <CountUp value={Math.round(ratio * 100)} />
              <span className="text-[15px] text-muted-foreground">%</span>
            </span>
          )}
        </div>
      </div>

      <Route stages={stages} at={at} running={running} failed={failed} done={done} ratio={ratio} />

      {/* Each save at GarlicSaves: the real status the engine reports (job.crypto). */}
      {running && crypto.length > 0 && (
        <ul className="flex flex-col gap-2">
          {crypto.map(([file, c]) => {
            const w = cryptoWords(c);
            return (
              <motion.li
                key={file}
                layout
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                className="flex items-center gap-3 rounded-2xl bg-tint/[0.045] px-4 py-3"
              >
                <span className={cn('relative grid size-8 shrink-0 place-items-center rounded-full', w.tone === 'busy' ? 'bg-warn-soft text-warn' : w.tone === 'wait' ? 'bg-sun-soft text-sun' : 'bg-select-soft text-primary')}>
                  {w.tone === 'work' ? <Spinner className="size-4" /> : <span className="soft-pulse size-2 rounded-full bg-current" />}
                </span>
                <div className="min-w-0 flex-1">
                  <div className="text-[14px] font-semibold">{slotTitle({ file, subtitle: '' })}</div>
                  <div className="truncate text-[12.5px] text-muted-foreground">{w.text}</div>
                </div>
                {typeof c.elapsed === 'number' && <span className="tabular shrink-0 font-mono text-[12px] text-muted-foreground">{clock(c.elapsed)}</span>}
              </motion.li>
            );
          })}
        </ul>
      )}
      {running && queuedLong && (
        <p className={cn('rounded-2xl px-4 py-3 text-[13.5px] leading-relaxed', queuedVeryLong ? 'bg-warn-soft text-warn' : 'bg-sun-soft text-foreground')}>
          {queuedVeryLong
            ? 'GarlicSaves has had this save in its queue for over 5 minutes. That’s their side being busy, not your PC or PS5. It will move on by itself; you can also stop and try again later. Your save is safe either way.'
            : 'GarlicSaves is busy right now, so your save is waiting in their queue. It moves on by itself; nothing is wrong on your side.'}
        </p>
      )}

      {/* The current stage's own numbers when there are no per-save rows. */}
      {running && !crypto.length && (dec || ratio !== null || job.wait) && (
        <p className="text-[13px] text-muted-foreground">
          {job.wait
            ? `Trying again in ${job.wait} s`
            : dec
              ? [dec.now ? `${slotTitle({ file: dec.now, subtitle: '' })} ${friendly(dec.nowStatus)}` : null, `${dec.done} unlocked`].filter(Boolean).join(' · ')
              : ratio !== null
                ? `${Math.min(p!.files, p!.total!)} of ${p!.total} files`
                : null}
        </p>
      )}
      {running && !ratio && !crypto.length && typeof p?.files === 'number' && job.stage === 'downloading' && (
        <p className="text-[13px] text-muted-foreground">{p.files} files copied</p>
      )}

      {running && job.hint && <p className="text-[14px] leading-relaxed text-warn">{hintText(job.hint.code)}</p>}
      {failed && <p className="rounded-2xl bg-bad-soft px-4 py-3 text-[14px] leading-relaxed text-bad">{errorText(job.error?.code, job.error?.detail, job.log)}</p>}
      {failed && entries.length > 0 && <JobDetails entries={entries} />}
    </div>
  );
}

/** The stages as a GPS route: done stops in mint, the current one pink with a flowing line to it, the rest hollow. */
function Route({ stages, at, running, failed, done, ratio }: { stages: string[]; at: number; running: boolean; failed: boolean; done: boolean; ratio: number | null }) {
  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center" role="progressbar" aria-valuemin={0} aria-valuemax={stages.length} aria-valuenow={done ? stages.length : Math.max(0, at)} aria-label="Progress">
        {stages.map((s, i) => {
          const passed = done || at > i;
          const now = !done && at === i;
          const last = i === stages.length - 1;
          return (
            <div key={s} className={cn('flex items-center', !last && 'flex-1')}>
              <motion.span
                initial={false}
                animate={{ scale: now ? 1 : 0.86 }}
                className={cn(
                  'relative grid size-3.5 shrink-0 place-items-center rounded-full',
                  passed && 'bg-ok',
                  now && (failed ? 'bg-bad' : 'bg-primary shadow-[0_0_0_5px_var(--select-soft)]'),
                  !passed && !now && 'border-2 border-line-strong',
                )}
                title={stageText(s)}
              >
                {now && running && <span className="absolute inset-[-6px] animate-ping rounded-full bg-primary/25" />}
              </motion.span>
              {!last && (
                <span className="relative mx-1.5 h-[3px] flex-1 overflow-hidden rounded-full bg-tint/[0.09]">
                  {passed && <span className="absolute inset-0 rounded-full bg-ok/70" />}
                  {now && running && (
                    <motion.span
                      className="route-flow absolute inset-y-0 left-0 rounded-full text-primary"
                      initial={false}
                      animate={{ width: ratio !== null ? `${Math.max(8, Math.round(ratio * 100))}%` : '100%' }}
                      style={{ opacity: ratio !== null ? 1 : 0.55 }}
                    />
                  )}
                </span>
              )}
            </div>
          );
        })}
      </div>
      <div className="hidden justify-between gap-2 text-[11.5px] text-muted-foreground sm:flex">
        {stages.map((s, i) => (
          <span key={s} className={cn('max-w-[9rem] truncate', i === at && !done && 'font-semibold text-foreground', i > 0 && i < stages.length - 1 && 'text-center', i === stages.length - 1 && 'text-right')}>
            {stageText(s)}
          </span>
        ))}
      </div>
    </div>
  );
}

/** The engine's log for a failed task: what it was doing when it stopped. Copyable for support. */
function JobDetails({ entries }: { entries: LogEntry[] }) {
  const text = entries
    .slice(-30)
    .map((e) => e.m ?? JSON.stringify(e))
    .join('\n');
  return (
    <details className="group rounded-xl border border-line bg-tint/[0.03] text-[12.5px]">
      <summary className="flex cursor-pointer list-none items-center justify-between px-4 py-2.5 text-muted-foreground hover:text-foreground">
        Details from the engine
        <button
          type="button"
          onClick={(e) => {
            e.preventDefault();
            void navigator.clipboard.writeText(text).catch(() => {});
          }}
          className="rounded-md px-2 py-0.5 text-[12px] hover:bg-tint/[0.08]"
        >
          Copy
        </button>
      </summary>
      <pre className="max-h-64 overflow-auto px-4 pb-3 font-mono leading-relaxed whitespace-pre-wrap text-foreground/80">{text}</pre>
    </details>
  );
}

/** The engine's hints while it waits on the PS5 (docs/API.md, Download errors). */
export function hintText(code: string | undefined) {
  switch (code) {
    case 'local_ipv6':
      return 'The PS5 is asking over IPv6, which this PC’s network adapter has turned off. Turn on IPv6 for the adapter in Windows network settings, then start Data Transfer on the PS5 again.';
    case 'upload_no_files_yet':
    case 'upload_no_files_unsupported':
      return 'The PS5 connected but didn’t take any files. Check the GTA VI saved data is deleted on the PS5, then pick Save Garage in Data Transfer again.';
    default:
      return 'Still waiting on the PS5. Keep Data Transfer open on it.';
  }
}

export const STAGES = {
  pair: ['pair_waiting_console', 'pair_reading', 'paired'],
  download: ['connecting', 'need_power', 'reading_list', 'downloading', 'decrypting', 'ready'],
  // Engine 1.56.0 keeps an edited save on this computer and encrypts it once, when it is sent back: saving edits (and
  // putting in a ready-made save) no longer waits on GarlicSaves, and the send-back starts by encrypting. A send-back
  // with nothing to encrypt starts at preparing, so the first two stops show as passed.
  patch: ['patching', 'ready_to_upload'],
  recover: ['recover_check', 'ready_to_upload'],
  // 0.4.2: the edits are locked (encrypted) before the PS5 save is deleted, so a GarlicSaves outage stops it there.
  prepare: ['encrypting', 'preparing'],
  upload: ['encrypting', 'importing', 'preparing', 'waiting_console', 'console_connected', 'transferring', 'uploaded'],
};

import { motion } from 'motion/react';
import { useEffect, useState } from 'react';
import { cn } from '../lib/cn';
import { errorText, slotTitle, stageText, type Job } from '../lib/sg';
import { CountUp } from './stats';
import { DoneMark, Spinner } from './ui';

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

/** The engine's running task: an overall bar, each stage with real details (time, files, which save), and errors. */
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

  // Overall: finished stages plus how far the current one is, when the engine tells us.
  const within = ratio ?? (dec ? Math.min(0.9, dec.done / (dec.done + 1)) : 0.15);
  const overall = job.status === 'done' ? 1 : at < 0 ? 0 : Math.min(1, (at + (running ? within : 0)) / Math.max(1, stages.length - 1));
  const started = running && job.stage ? stageStart(entries, job.stage) : null;
  const elapsed = started ? Math.max(0, Date.now() / 1000 - started) : null;

  const failed = job.status === 'error';
  const segs = Math.max(1, stages.length - 1);
  const fillOf = (i: number) => (job.status === 'done' ? 1 : at > i ? 1 : at === i ? (running ? within : failed ? 0.5 : 0) : 0);
  const pctNow = Math.round(overall * 100);

  return (
    <div className="flex flex-col gap-5" aria-live="polite">
      <div className="flex flex-col gap-3">
        <div className="flex items-end justify-between gap-4">
          <div className="flex min-w-0 flex-col gap-0.5">
            <span className={cn('text-[11px] font-medium tracking-[0.12em] uppercase', failed ? 'text-bad' : job.status === 'done' ? 'text-ok' : 'text-muted-foreground')}>
              {job.status === 'done' ? 'Done' : failed ? 'Stopped' : `Step ${Math.max(1, at + 1)} of ${stages.length}`}
            </span>
            <span className="truncate text-[15px] font-medium">{stageText(job.stage)}</span>
          </div>
          <div className="flex shrink-0 items-baseline gap-3">
            {elapsed !== null && <span className="tabular font-mono text-[12px] text-muted-foreground">{clock(elapsed)}</span>}
            <span className="font-heading text-[28px] leading-none font-semibold tracking-[-0.03em]">
              <CountUp value={pctNow} />
              <span className="text-[15px] text-muted-foreground">%</span>
            </span>
          </div>
        </div>
        <div className="flex gap-1" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={pctNow} aria-label="Progress">
          {Array.from({ length: segs }, (_, i) => {
            const f = fillOf(i);
            const live = running && at === i;
            return (
              <div key={i} className="relative h-1.5 flex-1 overflow-hidden rounded-full bg-white/[0.07]">
                <motion.div
                  className={cn('absolute inset-y-0 left-0 rounded-full', failed && at === i ? 'bg-bad' : job.status === 'done' ? 'bg-ok' : 'bg-primary', live && 'bar-flow')}
                  initial={false}
                  animate={{ width: `${Math.round(f * 100)}%` }}
                  transition={{ type: 'spring', stiffness: 120, damping: 24 }}
                />
              </div>
            );
          })}
        </div>
      </div>

      <ol className="flex flex-col">
        {stages.map((s, i) => {
          const done = job.status === 'done' ? true : at > i;
          const now = running && at === i;
          const stopped = failed && at === i;
          let detail: string | null = null;
          if (now) {
            if (dec) {
              const parts = [`${dec.done} unlocked`];
              if (dec.now) parts.unshift(`${slotTitle({ file: dec.now, subtitle: '' })} ${friendly(dec.nowStatus)}`);
              detail = parts.join(' · ');
            } else if (ratio !== null) detail = `${Math.min(p!.files, p!.total!)} of ${p!.total} files`;
            else if (typeof p?.files === 'number' && s === 'downloading') detail = `${p.files} files copied`;
            if (job.wait) detail = `trying again in ${job.wait}s`;
          }
          const last = i === stages.length - 1;
          return (
            <li key={s} className="relative flex gap-3 pb-3 last:pb-0">
              {!last && <span aria-hidden="true" className={cn('absolute top-6 bottom-0 left-[9.5px] w-px', done ? 'bg-ok/40' : 'bg-white/[0.08]')} />}
              <span className="relative z-[1] mt-px grid size-5 shrink-0 place-items-center">
                {done ? (
                  <DoneMark />
                ) : now ? (
                  <span className="relative grid size-5 place-items-center">
                    <Spinner className="absolute inset-0 size-5 text-primary" />
                    <span className="size-1.5 rounded-full bg-primary" />
                  </span>
                ) : stopped ? (
                  <span className="grid size-5 place-items-center rounded-full bg-bad text-[11px] font-bold text-background">!</span>
                ) : (
                  <span className="size-2 rounded-full bg-white/[0.16]" />
                )}
              </span>
              <div className="flex min-w-0 flex-1 flex-col gap-1.5">
                <div className={cn('flex items-center gap-3 text-[14px]', !done && !now && !stopped && 'text-muted-foreground', stopped && 'text-bad')}>
                  <span className={cn(now && 'font-medium')}>{stageText(s)}</span>
                </div>
                {now && detail && <span className="text-[12.5px] text-muted-foreground">{detail}</span>}
                {now && ratio !== null && (
                  <div className="h-1 overflow-hidden rounded-full bg-white/[0.07]">
                    <motion.div className="bar-flow h-full rounded-full bg-primary/80" animate={{ width: `${Math.round(ratio * 100)}%` }} />
                  </div>
                )}
              </div>
            </li>
          );
        })}
      </ol>

      {running && job.hint && <p className="text-[14px] leading-relaxed text-warn">{hintText(job.hint.code)}</p>}
      {job.status === 'error' && (
        <p className="rounded-xl bg-bad-soft px-4 py-3 text-[14px] leading-relaxed text-bad">{errorText(job.error?.code, job.error?.detail, job.log)}</p>
      )}
      {job.status === 'error' && entries.length > 0 && <JobDetails entries={entries} />}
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
    <details className="group rounded-xl border border-line bg-black/30 text-[12.5px]">
      <summary className="flex cursor-pointer list-none items-center justify-between px-4 py-2.5 text-muted-foreground hover:text-foreground">
        Details from the engine
        <button
          type="button"
          onClick={(e) => {
            e.preventDefault();
            void navigator.clipboard.writeText(text).catch(() => {});
          }}
          className="rounded-md px-2 py-0.5 text-[12px] hover:bg-white/[0.08]"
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
  patch: ['patching', 'encrypting', 'importing', 'ready_to_upload'],
  upload: ['preparing', 'waiting_console', 'console_connected', 'transferring', 'uploaded'],
};

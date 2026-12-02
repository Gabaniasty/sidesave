import { Check } from 'lucide-react';
import { cn } from '../lib/cn';
import { errorText, stageText, type Job } from '../lib/sg';
import { Spinner } from './ui';

/** The engine's running task, in words: its stage, file progress, and its error if it failed. */
export function JobLine({ job, stages }: { job: Job | null | undefined; stages: string[] }) {
  if (!job) return null;
  const at = stages.indexOf(job.stage);
  return (
    <div className="flex flex-col gap-4" aria-live="polite">
      <ol className="flex flex-col gap-2.5">
        {stages.map((s, i) => {
          const done = job.status === 'done' ? true : at > i;
          const now = job.status === 'running' && at === i;
          return (
            <li key={s} className={cn('flex items-center gap-3 text-[14px]', !done && !now && 'text-muted-foreground')}>
              {done ? (
                <span className="grid size-5 place-items-center rounded-full bg-ok text-surface">
                  <Check className="size-3" strokeWidth={3} />
                </span>
              ) : now ? (
                <Spinner className="text-ink" />
              ) : (
                <span className="size-5 rounded-full border border-line-strong" />
              )}
              <span className={cn(now && 'font-medium')}>{stageText(s)}</span>
              {now && typeof job.progress?.files === 'number' && typeof job.progress?.total === 'number' && job.progress.total > 0 && (
                <span className="tabular ml-auto text-[12.5px] text-muted-foreground">
                  {Math.min(job.progress.files, job.progress.total)} of {job.progress.total} files
                </span>
              )}
              {now && job.wait ? <span className="tabular ml-auto font-mono text-[12px] text-muted-foreground">{job.wait}s</span> : null}
            </li>
          );
        })}
      </ol>
      {job.status === 'running' && job.hint && <p className="text-[14px] leading-relaxed text-warn">{hintText(job.hint.code)}</p>}
      {job.status === 'error' && (
        <p className="rounded-xl bg-bad-soft px-4 py-3 text-[14px] leading-relaxed text-bad">
          {errorText(job.error?.code, job.error?.detail)}
        </p>
      )}
      {job.status === 'error' && (job.log?.length ?? 0) > 0 && <JobDetails log={job.log!} />}
    </div>
  );
}

/** The engine's log for a failed task: what it was doing when it stopped. Copyable for support. */
function JobDetails({ log }: { log: unknown[] }) {
  const lines = log.slice(-25).map((x) => {
    if (typeof x === 'string') return x;
    try {
      const o = x as Record<string, unknown>;
      return typeof o.message === 'string' ? o.message : JSON.stringify(x);
    } catch {
      return String(x);
    }
  });
  const text = lines.join('\n');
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

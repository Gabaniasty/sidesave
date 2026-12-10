import { useEffect, useRef } from 'react';
import { toast } from 'sonner';
import { useEngine } from './engine';
import { openLogs } from './logsPanel';
import { errorText, type Job } from './sg';

/** Tasks that write to the PS5, so a failure gets the "your saves are safe" reassurance. */
const WRITES_BACK = new Set(['upload', 'restore']);

function titleFor(job: Job): string {
  switch (job.kind) {
    case 'download':
      return 'Copying saves failed';
    case 'upload':
      return 'Sending the save back failed';
    case 'restore':
      return 'Putting the original back failed';
    case 'pair':
      return 'Pairing failed';
    case 'patch':
      return 'Saving your changes failed';
    case 'prepare':
      return 'Locking your save didn’t work yet';
    default:
      return 'Something went wrong';
  }
}

/**
 * Watches the engine's current task and, the moment one fails, surfaces it clearly and saves a log for it:
 *  - a plain-language popup that stays until dismissed, saying exactly what went wrong and (for send/restore) that the
 *    user's saves are safe and nothing was deleted, with a "View logs" button;
 *  - a dated snapshot of the log written to the PC automatically (logs\errors), its path shown in the popup, so a user
 *    can send it without any copying.
 * Each failed task is reported once (keyed on the job id). Use once, near the app root.
 */
export function useJobErrorReports() {
  const { state } = useEngine();
  const job = state?.job ?? null;
  const reported = useRef<number | null>(null);

  useEffect(() => {
    if (!job || job.status !== 'error' || job.id === reported.current) return;
    reported.current = job.id;

    const cause = errorText(job.error?.code, job.error?.detail, job.log);
    const safe =
      job.kind === 'prepare'
        ? ' Nothing on your PS5 changed. Don’t delete the save on your PS5 yet: the app tries again, and tells you when it’s safe.'
        : WRITES_BACK.has(String(job.kind))
          ? ' Your saves are safe: every save is backed up on this PC. Open “My saves” to send them back or put your originals back.'
          : '';
    const action = typeof window !== 'undefined' && window.sidesave?.readLog ? { label: 'View logs', onClick: () => openLogs() } : undefined;
    const show = (tail: string) => toast.error(titleFor(job), { description: cause + safe + tail, duration: Infinity, action });

    const saver = typeof window !== 'undefined' ? window.sidesave?.saveErrorLog : undefined;
    if (saver) {
      void saver({ code: job.error?.code ?? null, stage: job.stage, kind: String(job.kind), message: cause })
        .then((p) => show(p ? ` A copy of the log was saved to ${p}.` : ''))
        .catch(() => show(''));
    } else {
      show('');
    }
  }, [job]);
}

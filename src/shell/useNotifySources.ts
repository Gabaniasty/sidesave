import { useEffect, useRef } from 'react';
import { onlineOrDown, useGarlic } from '../components/GarlicStatus';
import { useEngine } from '../lib/engine';
import { forget, notify } from '../lib/notify';
import { useWaiting } from '../lib/safety';
import { useUpdate } from '../lib/updates';

/** Feeds the bell (0.5.0): GarlicSaves going down and coming back, the PS5 waiting for its saves, jobs that finished
 * or stopped, and an update that's ready. Jobs that had already finished when the app opened don't count. */
export function useNotifySources() {
  const { state } = useEngine();
  const garlic = onlineOrDown(useGarlic());
  const waiting = useWaiting();
  const update = useUpdate();

  const lastG = useRef<string | null>(null);
  useEffect(() => {
    const lv = garlic?.level ?? null;
    if (!lv) return;
    if (lastG.current && lastG.current !== lv)
      notify(
        lv === 'down'
          ? { key: 'garlic', tone: 'warn', title: 'GarlicSaves is down', body: 'Copying and sending wait until it’s back. Your saves are safe on this PC.' }
          : { key: 'garlic', tone: 'ok', title: 'GarlicSaves is back online', body: waiting ? 'Your PS5 is waiting: send your saves now.' : undefined, open: waiting ? 'saves' : undefined },
      );
    lastG.current = lv;
  }, [garlic?.level, waiting]);

  // Only when the app opens with the PS5 still waiting (a send that stops says so itself), not mid-send.
  const hasWaiting = !!waiting;
  const firstWaiting = useRef(true);
  useEffect(() => {
    const first = firstWaiting.current;
    firstWaiting.current = false;
    if (hasWaiting && first) notify({ key: 'waiting', tone: 'info', title: 'Your PS5 is waiting for its saves', body: 'They’re safe on this PC. Open My saves to send them back.', open: 'saves' });
    else if (!hasWaiting) forget('waiting');
  }, [hasWaiting]);

  const seen = useRef<number | null | undefined>(undefined);
  const job = state?.job ?? null;
  useEffect(() => {
    if (!state) return;
    if (seen.current === undefined) {
      seen.current = job?.id ?? null; // what was there when the app opened is old news
      return;
    }
    if (!job || job.status === 'running' || job.id === seen.current) return;
    seen.current = job.id;
    if (job.status === 'done') {
      if (job.kind === 'download') notify({ key: 'job-download', tone: 'ok', title: 'Your saves are copied', body: `${state.slots.length} saves are on this PC, backed up.` });
      if (job.kind === 'upload') notify({ key: 'job-upload', tone: 'ok', title: 'Sent to your PS5', body: 'Load it from the game’s menu.' });
      if (job.kind === 'pair') notify({ key: 'job-pair', tone: 'ok', title: 'PS5 paired', body: 'It trusts this PC now.' });
    } else if (job.status === 'error') {
      const what: Record<string, string> = { download: 'Copying stopped', upload: 'Sending stopped', restore: 'Putting the originals back stopped', prepare: 'Locking your save didn’t work yet', pair: 'Pairing stopped', patch: 'Saving your changes stopped' };
      notify({ key: 'job-error', tone: 'bad', title: what[job.kind] ?? 'Something stopped', body: job.kind === 'upload' || job.kind === 'prepare' ? 'Your saves are safe on this PC.' : 'Open Help for what to do.', open: job.kind === 'upload' ? 'saves' : 'help' });
    }
  }, [state, job]);

  useEffect(() => {
    if (update.state === 'ready') notify({ key: 'update', tone: 'info', title: `Update ${update.version ?? ''} is ready`.replace('  ', ' '), body: 'Restart the app to install it.' });
  }, [update.state, update.version]);
}

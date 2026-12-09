import { ArrowDownToLine, RotateCw, X } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useEffect, useRef, useState } from 'react';
import { useEngine } from '../lib/engine';
import { chime, installWords, useUpdate } from '../lib/updates';
import { UpdateFixes } from './HelpCenter';
import { Button } from './ui';

/**
 * The update card, bottom right. When a new version is found it chimes and shows the download as it happens (with
 * what's new); when it's downloaded it chimes again and offers the restart. Close it and the sidebar still shows the
 * progress and the restart. Restarting waits while a PS5 transfer is running, so a copy is never cut off.
 */
export function UpdateNotice() {
  const u = useUpdate();
  const { state } = useEngine();
  const [hidden, setHidden] = useState<string | null>(null);
  const heard = useRef<string | null>(null);

  const key = u.version ? `${u.version}:${u.state}` : null;
  useEffect(() => {
    if (!key || (u.state !== 'downloading' && u.state !== 'ready') || heard.current === key) return;
    heard.current = key;
    chime(u.state === 'downloading');
  }, [key, u.state]);

  const open = (u.state === 'downloading' || u.state === 'ready' || u.state === 'failed' || u.state === 'installing') && hidden !== key;
  const failed = u.state === 'failed';
  const manual = failed && u.kind === 'manual'; // a copy that never updates itself: "is out", with the download
  const installing = u.state === 'installing';
  const ready = u.state === 'ready';
  const transfer = state?.job?.status === 'running';
  const notes = u.notes ?? [];

  return (
    <AnimatePresence>
      {open && (
        <motion.aside
          key="update"
          role="status"
          aria-live="polite"
          initial={{ opacity: 0, y: 24, scale: 0.96 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: 16, scale: 0.97, transition: { duration: 0.2 } }}
          transition={{ type: 'spring', stiffness: 380, damping: 30 }}
          className="no-drag fixed right-5 bottom-5 z-40 w-[min(380px,calc(100vw-40px))] overflow-hidden rounded-[22px] border border-line bg-popover shadow-[var(--lift-2)]"
        >
          <div className="flex items-start gap-3.5 p-4">
            <span className="relative grid size-10 shrink-0 place-items-center rounded-xl bg-select-soft text-primary">
              {ready ? <RotateCw className="size-[18px]" strokeWidth={2} /> : <ArrowDownToLine className="size-[18px]" strokeWidth={2} />}
              {!ready && <span className="absolute inset-0 animate-ping rounded-xl bg-primary/15" />}
            </span>
            <div className="flex min-w-0 flex-1 flex-col gap-0.5">
              <span className="text-[14.5px] font-semibold">
                {manual ? `Version ${u.version} is out` : failed ? `Update ${u.version} needs a hand` : installing ? `Installing ${u.version}…` : ready ? `Update ${u.version} is ready` : `Update ${u.version} found`}
              </span>
              <span className="text-[13px] leading-snug text-muted-foreground">
                {manual
                  ? 'Download it to update this copy. Your saves and picks are kept.'
                  : failed
                    ? 'It couldn’t get through by itself. One click below fixes it.'
                    : installing
                      ? installWords(u).installing
                      : ready
                        ? u.retry
                          ? installWords(u).retry
                          : installWords(u).ready
                        : 'Downloading in the background. Keep going, nothing stops.'}
              </span>
            </div>
            <button
              type="button"
              aria-label="Hide"
              onClick={() => setHidden(key)}
              className="-mt-1 -mr-1 grid size-7 shrink-0 place-items-center rounded-lg text-muted-foreground hover:bg-tint/[0.07] hover:text-foreground"
            >
              <X className="size-4" />
            </button>
          </div>

          {failed && (
            <div className="px-4 pb-4">
              <UpdateFixes />
            </div>
          )}

          {u.state === 'downloading' && (
            <div className="flex items-center gap-3 px-4 pb-4">
              <span className="relative h-1.5 flex-1 overflow-hidden rounded-full bg-tint/[0.08]">
                <motion.span
                  className="absolute inset-y-0 left-0 rounded-full bg-primary"
                  animate={{ width: `${Math.max(3, u.percent ?? 0)}%` }}
                  transition={{ duration: 0.5, ease: 'easeOut' }}
                />
                <span className="bar-flow absolute inset-0 opacity-60" />
              </span>
              <span className="tabular w-9 text-right text-[12px] text-muted-foreground">{u.percent ?? 0}%</span>
            </div>
          )}

          {notes.length > 0 && !failed && (
            <div className="border-t border-line px-4 py-3">
              <span className="text-[11.5px] font-medium text-muted-foreground">What's new</span>
              <ul className="mt-1.5 flex flex-col gap-1">
                {notes.slice(0, 3).map((n) => (
                  <li key={n} className="flex gap-2 text-[12.5px] leading-snug">
                    <span className="mt-[7px] size-1 shrink-0 rounded-full bg-primary" />
                    <span className="line-clamp-2">{n}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {ready && (
            <div className="flex items-center justify-end gap-2 border-t border-line px-4 py-3">
              {transfer && <span className="mr-auto text-[12px] text-warn">Finish the PS5 transfer first</span>}
              <Button size="sm" variant="ghost" onClick={() => setHidden(key)}>
                Later
              </Button>
              <Button size="sm" disabled={transfer} onClick={() => window.sidesave?.restartToUpdate()}>
                <RotateCw className="size-3.5" />
                Restart now
              </Button>
            </div>
          )}
        </motion.aside>
      )}
    </AnimatePresence>
  );
}

import { ShieldCheck } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useEffect, useRef } from 'react';
import { useEngine } from '../lib/engine';
import { useWaiting } from '../lib/safety';
import { onlineOrDown, useGarlic } from './GarlicStatus';

/**
 * 0.4.2: while the PS5 save is deleted and the saves haven't gone back (safety.ts), every screen says so, calmly, with
 * the way back. And when GarlicSaves comes back from being down, a desktop notification says it's time to send.
 */
export function SavesWaitingBanner({ hidden, onOpen, inline }: { hidden: boolean; onOpen: () => void; /** A strip under the top bar, not floating. */ inline?: boolean }) {
  const waiting = useWaiting();
  const { state } = useEngine();
  const garlic = onlineOrDown(useGarlic());
  const sending = state?.job?.kind === 'upload' && state.job.status === 'running';

  const wasDown = useRef(false);
  useEffect(() => {
    if (!garlic) return;
    if (garlic.level === 'down') wasDown.current = true;
    else if (wasDown.current) {
      wasDown.current = false;
      if (!waiting) return;
      try {
        if (typeof Notification !== 'undefined' && Notification.permission === 'granted')
          new Notification('GTA 6 Unlocks: GarlicSaves is back', { body: 'Your PS5 is still waiting for its saves. Open the app and send them back now.' });
      } catch {
        /* no notifications here */
      }
    }
  }, [garlic, waiting]);

  return (
    <AnimatePresence>
      {waiting && !hidden && !sending && (
        <motion.button
          type="button"
          onClick={onOpen}
          initial={inline ? { height: 0, opacity: 0 } : { y: 40, opacity: 0 }}
          animate={inline ? { height: 'auto', opacity: 1 } : { y: 0, opacity: 1 }}
          exit={inline ? { height: 0, opacity: 0 } : { y: 40, opacity: 0 }}
          className={
            inline
              ? 'no-drag flex w-full shrink-0 items-center justify-center gap-3 overflow-hidden border-b border-ok/30 bg-ok-soft/60 px-4 py-1.5 text-[13.5px]'
              : 'no-drag fixed bottom-4 left-1/2 z-[55] flex -translate-x-1/2 items-center gap-3 rounded-full border border-ok/40 bg-panel/95 py-2 pr-2 pl-4 text-[13.5px] shadow-[var(--lift-2)] backdrop-blur-xl'
          }
        >
          <ShieldCheck className="size-4 shrink-0 text-ok" />
          <span>
            <strong className="font-semibold">Your PS5 is waiting for its saves.</strong>{' '}
            <span className="text-muted-foreground">They’re safe on this computer{garlic?.level === 'down' ? ' (GarlicSaves is down)' : ''}.</span>
          </span>
          <span className="rounded-full bg-primary px-3 py-1 text-[12.5px] font-semibold text-primary-foreground">Get them back</span>
        </motion.button>
      )}
    </AnimatePresence>
  );
}

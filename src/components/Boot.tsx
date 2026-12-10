import { AnimatePresence, motion } from 'motion/react';
import { useEffect, useState } from 'react';
import { Line } from '../kit/Loader';
import { easeOut } from '../kit/motion';
import { LogoMark } from '../shell/Mark';
import { WindowControls } from './WindowControls';

/**
 * The loading screen (0.5.0), shown only while the save engine hasn't answered yet and only after a short moment, so
 * a fast start never flashes it: the mark settles in, the name fades up, a hairline sweeps under it, and what's
 * happening is said in one quiet line. It lifts away into the app.
 */
export function Boot({ ready }: { ready: boolean }) {
  const [shown, setShown] = useState(false);
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    if (ready) return;
    const a = setTimeout(() => setShown(true), 250);
    const b = setTimeout(() => setSlow(true), 4000);
    return () => {
      clearTimeout(a);
      clearTimeout(b);
    };
  }, [ready]);

  return (
    <AnimatePresence>
      {!ready && shown && (
        <motion.div
          key="boot"
          className="grain fixed inset-0 z-50 grid place-items-center"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0, transition: { duration: 0.45, ease: easeOut } }}
          role="status"
          aria-live="polite"
        >
          <div className="drag absolute inset-x-0 top-0 z-10 flex h-12 items-center justify-end pr-2">
            <WindowControls />
          </div>
          <motion.div className="flex w-[240px] flex-col items-center gap-5" exit={{ y: -12, opacity: 0, filter: 'blur(4px)', transition: { duration: 0.35 } }}>
            <motion.span initial={{ opacity: 0, scale: 0.7, rotate: -8 }} animate={{ opacity: 1, scale: 1, rotate: 0 }} transition={{ type: 'spring', stiffness: 260, damping: 20 }}>
              <LogoMark className="size-12" />
            </motion.span>
            <motion.span initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.15, duration: 0.5, ease: easeOut }} className="text-[18px] font-semibold tracking-[-0.02em]">
              GTA 6 Unlocks
            </motion.span>
            <motion.span initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.3 }} className="w-full">
              <Line />
            </motion.span>
            <AnimatePresence mode="wait">
              <motion.span key={slow ? 'slow' : 'start'} initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="eyebrow text-center text-muted-foreground">
                {slow ? 'Still starting the save engine…' : 'Starting the save engine'}
              </motion.span>
            </AnimatePresence>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

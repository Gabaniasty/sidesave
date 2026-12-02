import { AnimatePresence, motion } from 'motion/react';
import { useEffect, useState } from 'react';
import { APP_NAME } from './layout';

/**
 * The first moment after the window opens, until the save engine answers (or is found not to be running): the app's
 * icon and what's happening, so the window is never blank.
 */
export function Boot({ ready }: { ready: boolean }) {
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    if (ready) return;
    const t = setTimeout(() => setSlow(true), 4000);
    return () => clearTimeout(t);
  }, [ready]);

  return (
    <AnimatePresence>
      {!ready && (
        <motion.div
          key="boot"
          className="fixed inset-0 z-50 grid place-items-center bg-background"
          initial={{ opacity: 1 }}
          exit={{ opacity: 0, transition: { duration: 0.45, ease: 'easeOut' } }}
          role="status"
          aria-live="polite"
        >
          <div className="absolute inset-0 bg-[radial-gradient(60%_50%_at_50%_40%,rgb(255_122_77/0.10),transparent_70%)]" aria-hidden="true" />
          <div className="relative flex flex-col items-center gap-6">
            <BootMark />
            <div className="flex flex-col items-center gap-2">
              <span className="font-heading text-[20px] font-semibold tracking-[-0.02em]">{APP_NAME}</span>
              <span className="text-[13px] text-muted-foreground">{slow ? 'Still starting. The first start can take a few seconds.' : 'Starting the save engine…'}</span>
            </div>
            <span className="relative h-[2px] w-40 overflow-hidden rounded-full bg-white/[0.08]" aria-hidden="true">
              <span className="boot-sweep absolute inset-y-0 w-1/3 rounded-full bg-primary" />
            </span>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

/** The app's icon, rising in with a soft coral glow behind it. */
export function BootMark({ size = 64 }: { size?: number }) {
  return (
    <span className="relative grid place-items-center" style={{ width: size, height: size }}>
      <motion.span
        className="absolute inset-[-30%] rounded-full bg-primary/25 blur-2xl"
        initial={{ opacity: 0, scale: 0.6 }}
        animate={{ opacity: [0, 0.9, 0.5], scale: 1 }}
        transition={{ duration: 1.4, ease: 'easeOut' }}
        aria-hidden="true"
      />
      <motion.img
        src="icon.png"
        alt=""
        draggable={false}
        className="relative size-full rounded-[18px] shadow-[0_20px_50px_-20px_rgb(0_0_0/0.9)] ring-1 ring-white/10"
        initial={{ opacity: 0, y: 8, scale: 0.92 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ duration: 0.7, ease: [0.2, 0.7, 0.2, 1] }}
      />
    </span>
  );
}

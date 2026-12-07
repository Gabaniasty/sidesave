import { AnimatePresence, motion } from 'motion/react';
import { useEffect, useState } from 'react';
import { AUTHOR } from './layout';
import { WindowControls } from './WindowControls';

const WORD = 'GTA 6 UNLOCKS';

/**
 * Shown only while the save engine hasn't answered yet (in the desktop app that's normally already done behind the
 * loading screen, so this is skipped). Same look as the desktop loading screen (electron/main.cjs, loadingPage), so
 * one flows into the other: the name rising in letter by letter, a thin pink line sweeping under it, and what's
 * happening. It only appears after a short moment, so a fast start never flashes it.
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
          className="fixed inset-0 z-50 grid place-items-center overflow-hidden bg-background"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0, transition: { duration: 0.5, ease: [0.4, 0, 0.2, 1] } }}
          role="status"
          aria-live="polite"
        >
          <Orbs />
          <div className="drag absolute inset-x-0 top-0 z-10 flex h-12 items-center justify-end pr-2">
            <WindowControls />
          </div>
          <motion.div className="relative flex flex-col items-center gap-7" exit={{ y: -10, filter: 'blur(6px)', opacity: 0, transition: { duration: 0.4 } }}>
            <motion.span initial={{ opacity: 0, scale: 0.8 }} animate={{ opacity: 1, scale: 1 }} transition={{ duration: 0.6, ease: [0.2, 0.7, 0.2, 1] }} aria-hidden="true" className="relative grid size-14 place-items-center">
              <span className="sg-loader absolute inset-0" />
              <span className="sg-loader-core size-3" />
            </motion.span>
            <h1 className="display flex text-[32px]" aria-label="GTA 6 Unlocks">
              {[...WORD].map((c, i) => (
                <motion.span
                  key={i}
                  aria-hidden="true"
                  className={c === '6' ? 'text-primary' : undefined}
                  initial={{ opacity: 0, y: 10, filter: 'blur(6px)' }}
                  animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
                  transition={{ delay: 0.05 + i * 0.035, duration: 0.6, ease: [0.2, 0.7, 0.2, 1] }}
                >
                  {c === ' ' ? ' ' : c}
                </motion.span>
              ))}
            </h1>
            <motion.span
              className="relative h-[3px] w-[220px] overflow-hidden rounded-full bg-tint/[0.08]"
              initial={{ opacity: 0, scaleX: 0.6 }}
              animate={{ opacity: 1, scaleX: 1 }}
              transition={{ delay: 0.5, duration: 0.6, ease: [0.2, 0.7, 0.2, 1] }}
              aria-hidden="true"
            >
              <span className="boot-sweep absolute inset-y-0 w-[38%] rounded-full bg-[linear-gradient(90deg,transparent,var(--primary),var(--sun),transparent)] shadow-[0_0_14px_var(--primary)]" />
            </motion.span>
            <motion.span className="h-5 text-[13px] text-muted-foreground" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.7 }}>
              {slow ? 'Still starting. The first start after an update takes longest.' : 'Starting the save engine…'}
            </motion.span>
          </motion.div>
          <motion.small className="absolute bottom-6 text-[11.5px] text-muted-foreground/70" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.9 }}>
            Edits a spare copy of your GTA VI story save · by {AUTHOR}
          </motion.small>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

/** Two soft pink glows drifting slowly behind the loader. */
function Orbs() {
  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-0">
      <motion.div
        className="absolute -top-[30vmax] -left-[25vmax] size-[70vmax] rounded-full bg-[radial-gradient(circle,var(--glow),transparent_62%)] opacity-40 blur-[10px]"
        animate={{ x: ['0vmax', '6vmax'], y: ['0vmax', '4vmax'], scale: [1, 1.12] }}
        transition={{ duration: 9, repeat: Infinity, repeatType: 'reverse', ease: 'easeInOut' }}
      />
      <motion.div
        className="absolute -right-[30vmax] -bottom-[35vmax] size-[70vmax] rounded-full bg-[radial-gradient(circle,var(--glow),transparent_62%)] opacity-30 blur-[10px]"
        animate={{ x: ['0vmax', '-5vmax'], y: ['0vmax', '-4vmax'], scale: [1.1, 1] }}
        transition={{ duration: 11, repeat: Infinity, repeatType: 'reverse', ease: 'easeInOut' }}
      />
    </div>
  );
}

import { ArrowRight, HardDriveDownload, PenLine, ShieldCheck, Wifi, type LucideIcon } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useCallback, useEffect, useState } from 'react';
import { LogoMark } from '../shell/Mark';
import { APP_NAME, AUTHOR } from './layout';
import { cn } from '../lib/cn';
import { Button } from './ui';

const KEY = 'gta6u-intro-v1';

const SCENES: { eyebrow: string; title: string; body: string; icons: LucideIcon[] }[] = [
  {
    eyebrow: 'Welcome',
    title: 'Your story save, your rules.',
    body: 'Money, cars, outfits, weapons and 100% completion for GTA VI story mode on PS5. No jailbreak.',
    icons: [PenLine],
  },
  {
    eyebrow: 'Safe by design',
    title: 'Your real save never changes.',
    body: 'You make a spare save in the game and only that copy is edited. Every save is backed up on this PC first.',
    icons: [ShieldCheck],
  },
  {
    eyebrow: 'How it works',
    title: 'Copy, change, send back.',
    body: 'This PC copies your saves over your home network, you pick your changes, and the spare goes back to your PS5.',
    icons: [Wifi, HardDriveDownload, PenLine],
  },
];

function seen() {
  try {
    return localStorage.getItem(KEY) === '1';
  } catch {
    return true;
  }
}

/**
 * The first launch (0.5.0): one calm card over the app, three short pages (what it does, why your save is safe, how
 * it works), each with a small drawing made of the app's own icons. Shown once; Skip, Esc and the arrow keys work.
 */
export function Intro() {
  const [open, setOpen] = useState(() => !seen());
  const [i, setI] = useState(0);
  const last = i === SCENES.length - 1;

  const close = useCallback(() => {
    setOpen(false);
    try {
      localStorage.setItem(KEY, '1');
    } catch {
      /* shown again next launch */
    }
  }, []);
  const next = useCallback(() => (last ? close() : setI((v) => v + 1)), [last, close]);

  useEffect(() => {
    if (!open) return;
    const on = (e: KeyboardEvent) => {
      if (e.key === 'Escape') close();
      else if (e.key === 'ArrowRight' || e.key === 'Enter') next();
      else if (e.key === 'ArrowLeft') setI((v) => Math.max(0, v - 1));
    };
    window.addEventListener('keydown', on);
    return () => window.removeEventListener('keydown', on);
  }, [open, next, close]);

  const s = SCENES[i];

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          key="intro"
          className="fixed inset-0 z-[60] grid place-items-center bg-[rgb(16_24_40/0.35)] p-6 backdrop-blur-[6px]"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0, transition: { duration: 0.3 } }}
          role="dialog"
          aria-label={`Welcome to ${APP_NAME}`}
        >
          <motion.div
            className="flex w-[min(480px,100%)] flex-col overflow-hidden rounded-[24px] border border-line bg-panel shadow-[var(--lift-2)]"
            initial={{ opacity: 0, y: 16, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 8, scale: 0.98 }}
            transition={{ type: 'spring', stiffness: 260, damping: 26 }}
          >
            {/* The drawing: the app's icons on a soft dotted ground. */}
            <div className="relative grid h-[200px] place-items-center overflow-hidden border-b border-line bg-subtle [background-image:radial-gradient(var(--line-strong)_1px,transparent_1px)] [background-size:16px_16px]">
              <AnimatePresence mode="wait">
                <motion.div key={i} className="flex items-center gap-3" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }} transition={{ duration: 0.35 }}>
                  {i === 0 && <LogoMark className="size-16 drop-shadow-[0_12px_24px_rgb(21_94_239/0.35)]" />}
                  {i > 0 &&
                    s.icons.map((Icon, k) => (
                      <motion.span
                        key={k}
                        initial={{ opacity: 0, scale: 0.6 }}
                        animate={{ opacity: 1, scale: 1 }}
                        transition={{ delay: 0.1 + k * 0.12, type: 'spring', stiffness: 320, damping: 20 }}
                        className="flex items-center gap-3"
                      >
                        {k > 0 && <span className="h-px w-6 bg-line-strong" />}
                        <span className="grid size-14 place-items-center rounded-2xl border border-line bg-panel text-select shadow-[var(--lift-1)]">
                          <Icon className="size-6" strokeWidth={1.75} />
                        </span>
                      </motion.span>
                    ))}
                </motion.div>
              </AnimatePresence>
            </div>

            <div className="flex flex-col gap-2 px-7 pt-6 pb-2">
              <AnimatePresence mode="wait">
                <motion.div key={i} className="flex flex-col gap-2" initial={{ opacity: 0, x: 12 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -12 }} transition={{ duration: 0.25 }}>
                  <span className="eyebrow text-select">{s.eyebrow}</span>
                  <h1 className="text-[22px] leading-tight font-semibold tracking-[-0.025em]">{s.title}</h1>
                  <p className="text-[14px] leading-relaxed text-muted-foreground">{s.body}</p>
                </motion.div>
              </AnimatePresence>
            </div>

            <div className="flex items-center justify-between gap-4 px-7 pt-4 pb-6">
              <div className="flex items-center gap-1.5" aria-label={`Page ${i + 1} of ${SCENES.length}`}>
                {SCENES.map((_, k) => (
                  <button key={k} type="button" aria-label={`Page ${k + 1}`} onClick={() => setI(k)} className="py-2">
                    <motion.span animate={{ width: k === i ? 20 : 6 }} className={cn('block h-1.5 rounded-full', k === i ? 'bg-foreground' : 'bg-line-strong')} />
                  </button>
                ))}
              </div>
              <div className="flex items-center gap-1">
                {!last && (
                  <Button variant="ghost" size="md" onClick={close}>
                    Skip
                  </Button>
                )}
                <Button size="md" onClick={next}>
                  {last ? 'Get started' : 'Next'}
                  <ArrowRight className="size-4" />
                </Button>
              </div>
            </div>
            <span className="border-t border-line px-7 py-3 text-[11px] text-faint">by {AUTHOR} · Not affiliated with Rockstar Games or Sony Interactive Entertainment.</span>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

import { ArrowRight, ShieldCheck, Sparkles, Wifi } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useCallback, useEffect, useState } from 'react';
import { BlurText, Shine } from './fx';
import { APP_NAME, AUTHOR, Mark } from './layout';
import { Button } from './ui';

const KEY = 'gta6u-intro-v1';
const HOLD = 6500;

const SCENES = [
  {
    art: 'extra-vice-city-sign-1600.webp',
    icon: Sparkles,
    eyebrow: APP_NAME,
    title: 'Your story save, unlocked.',
    body: 'Money, cars, outfits, weapons, skills and 100% completion for GTA VI story mode on PS5.',
  },
  {
    art: 'place-leonida-keys-1600.webp',
    icon: ShieldCheck,
    eyebrow: 'Safe by design',
    title: 'Your real save never changes.',
    body: 'You make a spare save in the game. Only that copy is edited, and every save is backed up on this PC first.',
  },
  {
    art: 'place-port-gellhorn-1600.webp',
    icon: Wifi,
    eyebrow: 'How it works',
    title: 'No jailbreak. Just your home network.',
    body: 'This PC copies your saves over, you pick your changes, and the spare goes back to your PS5. Nothing is installed on the console.',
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
 * The first launch opens on three full-window scenes before anything else: what the app does, why the real save is
 * safe, and how it works. Shown once; it moves on by itself, and Skip, Esc or the arrow keys work too.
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
    if (!open || last) return;
    const t = setTimeout(next, HOLD);
    return () => clearTimeout(t);
  }, [open, i, last, next]);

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
          className="dark fixed inset-0 z-[60] overflow-hidden bg-[#050608] text-foreground"
          initial={{ opacity: 1 }}
          exit={{ opacity: 0, scale: 1.02, filter: 'blur(8px)', transition: { duration: 0.6, ease: 'easeInOut' } }}
          role="dialog"
          aria-label={`Welcome to ${APP_NAME}`}
        >
          <AnimatePresence initial={false}>
            <motion.div
              key={s.art}
              className="absolute inset-0"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 1.2, ease: 'easeOut' }}
            >
              <motion.img
                src={`art/${s.art}`}
                alt=""
                className="absolute inset-0 size-full object-cover"
                initial={{ scale: 1.06 }}
                animate={{ scale: 1.16, x: '-1.5%' }}
                transition={{ duration: HOLD / 1000 + 2, ease: 'linear' }}
              />
            </motion.div>
          </AnimatePresence>
          <div className="absolute inset-0 bg-[linear-gradient(90deg,rgb(5_6_8/0.94)_0%,rgb(5_6_8/0.72)_45%,rgb(5_6_8/0.2)_100%)]" />
          <div className="absolute inset-0 bg-[linear-gradient(0deg,rgb(5_6_8/0.95)_0%,transparent_45%)]" />
          <div className="absolute inset-0 bg-[radial-gradient(70%_60%_at_0%_100%,rgb(255_122_77/0.22),transparent_70%)]" />

          {/* The top strip drags the window; Windows' own buttons sit at its right end. */}
          <div className="drag absolute inset-x-0 top-0 flex h-12 items-center gap-2.5 px-5">
            <Mark className="size-[22px] rounded-[7px]" />
            <span className="font-heading text-[14px] font-semibold">{APP_NAME}</span>
          </div>

          <div className="relative flex h-full flex-col justify-end px-6 pt-16 pb-8 sm:px-14 sm:pb-12 lg:px-20 lg:pb-16">
            <AnimatePresence mode="wait">
              <motion.div key={i} className="flex max-w-[880px] flex-col gap-6" exit={{ opacity: 0, y: -10, filter: 'blur(6px)', transition: { duration: 0.3 } }}>
                <motion.span
                  className="flex items-center gap-3 font-mono text-[12px] tracking-[0.18em] text-primary uppercase"
                  initial={{ opacity: 0, x: -10 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ duration: 0.5 }}
                >
                  <s.icon className="size-4" />
                  {s.eyebrow}
                </motion.span>
                <h1 className="text-[clamp(40px,6.4vw,96px)] leading-[0.95] font-semibold tracking-[-0.045em] text-white">
                  <BlurText text={s.title} delay={0.1} />
                </h1>
                <motion.p
                  className="max-w-[52ch] text-[clamp(15px,1.3vw,19px)] leading-relaxed text-white/75"
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: 0.5, duration: 0.6 }}
                >
                  {s.body}
                </motion.p>
              </motion.div>
            </AnimatePresence>

            <div className="mt-12 flex flex-wrap items-center gap-x-8 gap-y-5">
              <div className="flex flex-1 items-center gap-2" aria-label={`Scene ${i + 1} of ${SCENES.length}`}>
                {SCENES.map((_, k) => (
                  <button key={k} type="button" aria-label={`Scene ${k + 1}`} onClick={() => setI(k)} className="group py-3">
                    <span className="block h-[3px] w-14 overflow-hidden rounded-full bg-white/15 sm:w-20">
                      <motion.span
                        key={k === i ? `on-${i}` : `off-${k}`}
                        className="block h-full rounded-full bg-white"
                        initial={{ width: k < i ? '100%' : '0%' }}
                        animate={{ width: k < i ? '100%' : k === i ? '100%' : '0%' }}
                        transition={k === i ? { duration: last ? 0.6 : HOLD / 1000, ease: 'linear' } : { duration: 0 }}
                      />
                    </span>
                  </button>
                ))}
                <span className="tabular ml-3 font-mono text-[12px] text-white/50">
                  {String(i + 1).padStart(2, '0')} / {String(SCENES.length).padStart(2, '0')}
                </span>
              </div>
              <div className="flex items-center gap-2">
                {!last && (
                  <Button variant="ghost" onClick={close} className="text-white/60 hover:text-white">
                    Skip
                  </Button>
                )}
                <Button size="lg" onClick={next} className="relative overflow-hidden px-7">
                  {last && <Shine every={2.5} />}
                  {last ? 'Get started' : 'Next'}
                  <ArrowRight className="size-4" />
                </Button>
              </div>
            </div>
            <span className="mt-6 text-[11.5px] text-white/35">
              by {AUTHOR} · Not affiliated with Rockstar Games or Sony Interactive Entertainment.
            </span>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

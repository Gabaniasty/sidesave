import { ArrowRight, Car, Check, Crosshair, Gamepad2, LogIn, MapPin, ShieldCheck, Shirt, Target, User, Wallet, Wifi, type LucideIcon } from 'lucide-react';
import { motion } from 'motion/react';
import { useEffect, useState } from 'react';
import { openHelp } from '../components/HelpCenter';
import { AUTHOR, Wordmark } from '../components/layout';
import { SceneBackdrop } from '../components/SceneBackdrop';
import { WindowControls } from '../components/WindowControls';
import { Tag } from '../components/ui';
import { cn } from '../lib/cn';
import { useEngine } from '../lib/engine';
import { isDemo } from '../lib/sg';
import { CHECK_KEY } from './Check';

/** What the editor changes, each with its art: the strip under the home screen. */
const EDITS: { key: string; icon: LucideIcon; label: string; img: string }[] = [
  { key: 'money', icon: Wallet, label: 'Money', img: 'art/official/cover-art-1920.webp' },
  { key: 'garage', icon: Car, label: 'Garage', img: 'art/official/jl-motel-1920.webp' },
  { key: 'wardrobe', icon: Shirt, label: 'Wardrobe', img: 'art/lucia-portrait-1200.webp' },
  { key: 'weapons', icon: Crosshair, label: 'Weapons', img: 'art/official/jl-lock-and-load-1920.webp' },
  { key: 'character', icon: User, label: 'Character', img: 'art/jason-portrait-1200.webp' },
  { key: 'completion', icon: Target, label: '100%', img: 'art/official/leonida-map-1800.webp' },
  { key: 'teleport', icon: MapPin, label: 'Teleport', img: 'art/place-mount-kalaga-1600.webp' },
];

const ease = [0.2, 0.7, 0.2, 1] as const;
const rise = (d: number) => ({ initial: { opacity: 0, y: 14 }, animate: { opacity: 1, y: 0 }, transition: { delay: d, duration: 0.55, ease } });

/**
 * Home. First run: a postcard (the art, the stamp) and the three-part setup you do once — check the connection, sign
 * in to GarlicSaves, pair the PS5 — each ticked from the engine's real state. After that: "Ready when you are", the
 * three moves of every session (copy, edit, send) and how GarlicSaves is doing right now.
 */
export function Welcome({ onStart }: { onStart: () => void }) {
  const { state, offline } = useEngine();
  const g = state?.garlic;
  const [checked] = useState(() => {
    try {
      return !!localStorage.getItem(CHECK_KEY);
    } catch {
      return false;
    }
  });
  const setup = [
    { icon: Wifi, title: 'Check your connection', text: 'We test GarlicSaves, your firewall and IPv6, and fix what we can.', done: checked },
    { icon: LogIn, title: 'Sign in to GarlicSaves', text: 'The free service that unlocks and re-locks PS5 saves.', done: !!state && (!g || g.signedIn) },
    { icon: Gamepad2, title: 'Pair your PS5', text: 'Type one code on your PS5. It stays paired after that.', done: !!state?.paired },
  ];
  const setupDone = setup.every((s) => s.done) && !!state?.console;
  const health = state?.garlicHealth;

  return (
    <div className="relative flex h-full w-full flex-col overflow-hidden bg-background">
      <SceneBackdrop />
      <header className="drag relative z-10 flex h-[64px] shrink-0 items-center gap-4 pr-2 pl-6">
        <span className="flex flex-col leading-none">
          <Wordmark className="text-[16px]" />
          <span className="mt-1 text-[10.5px] text-muted-foreground">
            by {AUTHOR}
            {isDemo() && <span className="ml-1.5 rounded border border-dashed border-line-strong px-1 font-mono text-[9.5px]">demo</span>}
          </span>
        </span>
        <span className="flex-1" />
        {state?.console && (
          <Tag tone="ok">{state.console.name || 'PS5'}</Tag>
        )}
        <WindowControls />
      </header>

      <div className="relative z-10 flex min-h-0 flex-1 flex-col overflow-y-auto">
        <div className="mx-auto flex min-h-0 w-full max-w-[1320px] flex-1 flex-col gap-6 px-4 pb-[clamp(12px,2.5vh,24px)] sm:px-6 md:flex-row">
          {/* The postcard. */}
          <motion.div
            initial={{ opacity: 0, scale: 0.98 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.8, ease }}
            className="relative min-h-[240px] overflow-hidden rounded-[28px] bg-raised shadow-[var(--lift-2)] md:min-h-0 md:flex-[0_0_38%] xl:flex-[0_0_42%]"
          >
            <motion.img
              src={setupDone ? 'art/jason-portrait-1200.webp' : 'art/lucia-portrait-1200.webp'}
              alt=""
              draggable={false}
              initial={{ scale: 1.08 }}
              animate={{ scale: 1 }}
              transition={{ duration: 1.6, ease }}
              className="absolute inset-0 size-full object-cover object-[center_20%]"
            />
            <div className="absolute inset-0 bg-[linear-gradient(180deg,transparent_45%,rgb(18_13_38/0.55))]" />
            <div className="absolute right-6 bottom-6 left-6 flex flex-wrap items-end justify-between gap-4">
              <motion.div
                initial={{ opacity: 0, y: 24, rotate: -9 }}
                animate={{ opacity: 1, y: 0, rotate: -3 }}
                transition={{ delay: 0.45, type: 'spring', stiffness: 120, damping: 14 }}
                className="stamp px-[18px] pt-3.5 pb-3"
              >
                <div className="eyebrow text-[10.5px]">Greetings from</div>
                <div className="display text-[34px] text-[var(--stamp-ink)]">LEONIDA</div>
              </motion.div>
              <span className="rounded-full bg-[rgb(18_13_38/0.62)] px-3 py-2 text-[12px] text-[#fff3ea] backdrop-blur">Story mode saves · PS5 · no jailbreak</span>
            </div>
          </motion.div>

          {/* The words. */}
          <div className="flex min-w-0 flex-1 flex-col justify-center gap-[clamp(12px,2.4vh,24px)] py-2 sm:px-2 lg:px-8 xl:px-12">
            {setupDone ? (
              <>
                <motion.span {...rise(0.1)} className="eyebrow text-sun">Welcome back</motion.span>
                <motion.h1 {...rise(0.16)} className="display text-[clamp(30px,min(4.2vw,7vh),60px)]">
                  Ready when
                  <br />
                  you are.
                </motion.h1>
                <motion.p {...rise(0.22)} className="max-w-[520px] text-[15.5px] leading-relaxed lg:text-[17px] text-muted-foreground">
                  {state?.hasSession
                    ? 'Your saves are copied. Pick up where you left off: choose a save, change what you like, send it back.'
                    : 'Your PS5 is paired. Copy your saves, change what you like, and send them back.'}
                </motion.p>
                <motion.ol {...rise(0.28)} className="flex flex-wrap items-center gap-3" aria-label="Every session">
                  {['Copy from PS5', 'Edit', 'Send back'].map((t, i) => (
                    <li key={t} className="flex items-center gap-3">
                      <span className="flex items-center gap-2.5 rounded-full bg-tint/[0.06] py-1.5 pr-4 pl-1.5 text-[14px] font-semibold">
                        <span className={cn('grid size-7 place-items-center rounded-full font-heading text-[13px] font-extrabold', i === 0 ? 'bg-primary text-primary-foreground' : 'bg-tint/[0.08]')}>{i + 1}</span>
                        {t}
                      </span>
                      {i < 2 && <span aria-hidden="true" className="h-[3px] w-6 rounded-full bg-tint/[0.12]" />}
                    </li>
                  ))}
                </motion.ol>
                <Health health={health} />
              </>
            ) : (
              <>
                <motion.span {...rise(0.1)} className="eyebrow text-sun">Welcome</motion.span>
                <motion.h1 {...rise(0.16)} className="display text-[clamp(30px,min(4.2vw,7vh),60px)]">
                  Your story save,
                  <br />
                  your rules.
                </motion.h1>
                <motion.p {...rise(0.22)} className="max-w-[540px] text-[15.5px] leading-relaxed lg:text-[17px] text-muted-foreground">
                  Copy your GTA VI save from your PS5, change what you like, and send it back. First, a short setup you only ever do once.
                </motion.p>
                <ol className="flex max-w-[560px] flex-col gap-2">
                  {setup.map((s, i) => (
                    <motion.li key={s.title} {...rise(0.28 + i * 0.07)} className="flex items-center gap-4 rounded-[18px] bg-panel/80 px-4 py-[clamp(8px,1.4vh,14px)] shadow-[var(--lift-1)] backdrop-blur">
                      <span className={cn('display w-9 text-[22px]', s.done ? 'text-ok' : 'text-primary')}>{s.done ? <Check className="size-6" strokeWidth={3} /> : `0${i + 1}`}</span>
                      <div className="min-w-0 flex-1">
                        <div className="text-[15.5px] font-semibold">{s.title}</div>
                        <div className="text-[13px] leading-snug text-muted-foreground">{s.text}</div>
                      </div>
                      <s.icon className="size-5 shrink-0 text-muted-foreground" />
                    </motion.li>
                  ))}
                </ol>
              </>
            )}

            <motion.div {...rise(0.5)} className="flex flex-wrap items-center gap-5">
              <button
                type="button"
                onClick={onStart}
                disabled={!state && !offline}
                className="group inline-flex h-[clamp(46px,6.5vh,56px)] items-center gap-3 rounded-2xl bg-primary px-7 font-heading text-[16px] font-bold text-primary-foreground [font-stretch:112%] shadow-[0_14px_34px_-14px_var(--glow)] transition-[transform,box-shadow,filter] duration-200 hover:-translate-y-0.5 hover:shadow-[0_20px_40px_-14px_var(--glow)] hover:brightness-105 active:translate-y-0 disabled:opacity-40"
              >
                {!state && !offline ? 'Starting…' : setupDone ? (state?.hasSession ? 'Pick up where I left off' : 'Copy my saves') : setup.some((s) => s.done) ? 'Continue setup' : 'Start setup'}
                <ArrowRight className="size-[18px] transition-transform duration-200 group-hover:translate-x-1" strokeWidth={2.4} />
              </button>
              <button type="button" onClick={openHelp} className="text-[14.5px] font-medium text-primary underline-offset-4 hover:underline">
                What does this app change on my PC?
              </button>
            </motion.div>
            <motion.p {...rise(0.56)} className="flex items-center gap-2.5 text-[13.5px] text-muted-foreground">
              <ShieldCheck className="size-[18px] shrink-0 text-ok" />
              Your original save is always kept on this PC. Nothing is ever deleted.
            </motion.p>
          </div>
        </div>

        {/* What you can change. */}
        <div className="mx-auto w-full max-w-[1320px] shrink-0 px-4 pb-[clamp(12px,2.5vh,24px)] sm:px-6">
          <motion.ul {...rise(0.62)} className="flex gap-3 overflow-x-auto pb-1 [scrollbar-width:none]">
            {EDITS.map((e, i) => (
              <motion.li
                key={e.key}
                initial={{ opacity: 0, y: 16 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.66 + i * 0.05, duration: 0.5, ease }}
                className="group relative h-[clamp(56px,10vh,96px)] min-w-[130px] flex-1 overflow-hidden rounded-[18px] bg-raised"
              >
                <img src={e.img} alt="" draggable={false} className="absolute inset-0 size-full object-cover opacity-80 transition-transform duration-500 group-hover:scale-105" />
                <div className="absolute inset-0 bg-[linear-gradient(180deg,transparent_20%,rgb(18_13_38/0.78))]" />
                <span className="absolute bottom-2.5 left-3 flex items-center gap-2 text-[13.5px] font-semibold text-[#fff3ea]">
                  <e.icon className="size-4" />
                  {e.label}
                </span>
              </motion.li>
            ))}
          </motion.ul>
        </div>
      </div>
    </div>
  );
}

/** GarlicSaves right now, from the engine's own recent requests (nothing is sent to find out). */
function Health({ health }: { health: { state: string; kind?: string; seconds?: number; minutes?: number } | null | undefined }) {
  const [, tick] = useState(0);
  useEffect(() => {
    const t = setInterval(() => tick((n) => n + 1), 30_000);
    return () => clearInterval(t);
  }, []);
  if (!health) return null;
  const t =
    health.state === 'ok'
      ? { tone: 'ok' as const, text: 'GarlicSaves is quick right now' }
      : health.state === 'slow'
        ? { tone: 'warn' as const, text: `GarlicSaves is slow (${health.kind === 'keys' ? 'keys' : 'queue'} took ${health.seconds ?? '?'} s)` }
        : health.state === 'limited'
          ? { tone: 'bad' as const, text: `GarlicSaves is limiting requests for about ${health.minutes ?? '?'} min` }
          : { tone: 'bad' as const, text: 'GarlicSaves is busy: expect waits' };
  return (
    <motion.div {...rise(0.34)}>
      <Tag tone={t.tone}>{t.text}</Tag>
    </motion.div>
  );
}

import { ArrowRight, BadgeCheck, Car, Crosshair, Gamepad2, MapPin, Shirt, Target, User, Wallet, type LucideIcon } from 'lucide-react';
import { motion } from 'motion/react';
import { useState } from 'react';
import { Coverflow, CoverDots, type CoverItem } from '../components/Coverflow';
import { BlurText } from '../components/fx';
import { Wordmark, AUTHOR } from '../components/layout';
import { cn } from '../lib/cn';
import { isDemo } from '../lib/sg';
import { useEngine } from '../lib/engine';
import { WindowControls } from '../components/WindowControls';

/** The cards in the carousel — what the editor can change, each with GTA VI artwork. */
type Card = CoverItem & { icon: LucideIcon; blurb: string };
const CARDS: Card[] = [
  { key: 'money', icon: Wallet, label: 'Money & bank', tag: 'Cash', img: 'art/official/cover-art-1920.webp', blurb: 'Set cash and bank balances for Jason, Lucia and the family savings.' },
  { key: 'garage', icon: Car, label: 'Garage', tag: 'Vehicles', img: 'art/official/jl-motel-1920.webp', blurb: 'Park the cars you want and set custom plates on the ones that allow it.' },
  { key: 'wardrobe', icon: Shirt, label: 'Wardrobe', tag: 'Outfits', img: 'art/lucia-portrait-1200.webp', blurb: 'Unlock outfits, and fix hair, make-up and tattoo shops that get stuck.' },
  { key: 'weapons', icon: Crosshair, label: 'Weapons', tag: 'Loadout', img: 'art/official/jl-lock-and-load-1920.webp', blurb: 'Give yourself the weapons you want, ready in the wheel.' },
  { key: 'character', icon: User, label: 'Character', tag: 'Looks & skills', img: 'art/jason-portrait-1200.webp', blurb: 'Adjust stats and appearance for Jason and Lucia.' },
  { key: 'completion', icon: Target, label: '100% completion', tag: 'Progress', img: 'art/official/leonida-map-1800.webp', blurb: 'Tick off collectibles, stunts and tasks toward 100%.' },
  { key: 'teleport', icon: MapPin, label: 'Teleport', tag: 'Map', img: 'art/place-mount-kalaga-1600.webp', blurb: 'Drop the player anywhere across Leonida.' },
];

/**
 * The home screen, built like a game launcher (the reference): a dark scene, a floating panel, a 3D cover-flow of
 * everything you can edit, a circular readiness ring, and one big button that picks up where you left off. All the
 * app's real state (engine, PS5, sign-in, pairing, copied saves) drives the ring and the status chip.
 */
export function Welcome({ onStart }: { onStart: () => void }) {
  const { state, offline } = useEngine();
  const g = state?.garlic;
  const [active, setActive] = useState(2);

  // How ready we are, out of five, drives the circular ring.
  const checks = [
    offline ? false : !!state,
    !!state?.console,
    state ? !g || g.signedIn : false,
    !!state?.paired,
    !!state?.hasSession,
  ];
  const ready = checks.filter(Boolean).length;
  const started = ready > 1;
  const card = CARDS[active];

  const status = offline
    ? { text: 'Engine not running', ok: false as const }
    : !state
      ? { text: 'Starting the engine…', ok: null }
      : state.console
        ? { text: `${state.console.name || 'PS5'} connected`, ok: true as const }
        : { text: 'No PS5 connected yet', ok: null };

  return (
    <div className="relative h-full w-full overflow-hidden bg-[#070709]">
      {/* The dark scene behind the launcher: a blurred night-city still, darkened, with a violet glow and a vignette. */}
      <div aria-hidden="true" className="pointer-events-none absolute inset-0">
        <img src="art/texture-night-city-1600.webp" alt="" className="size-full scale-110 object-cover opacity-40 blur-[3px]" draggable={false} />
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_60%_55%_at_50%_42%,var(--loader-glow),transparent_70%)] opacity-70" />
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_120%_90%_at_50%_120%,#000,transparent_60%),linear-gradient(180deg,rgba(7,7,9,0.6),transparent_30%,rgba(7,7,9,0.85))]" />
      </div>

      {/* The floating launcher panel. */}
      <div className="relative z-10 grid h-full place-items-center p-4 sm:p-8">
        <motion.section
          initial={{ opacity: 0, y: 22, scale: 0.98 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          transition={{ duration: 0.7, ease: [0.2, 0.7, 0.2, 1] }}
          className="relative flex h-full max-h-[760px] w-full max-w-[1120px] flex-col overflow-hidden rounded-[28px] border border-white/[0.08] bg-[rgba(16,16,20,0.72)] shadow-[0_40px_120px_-30px_rgba(0,0,0,0.9)] backdrop-blur-2xl"
        >
          {/* A soft violet glow pooled behind the centre card. */}
          <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 h-2/3 bg-[radial-gradient(ellipse_50%_70%_at_50%_0%,var(--loader-glow),transparent_70%)] opacity-60" />

          {/* Top bar: logo, a quiet tab, and the live status chip. */}
          <header className="drag relative flex items-center justify-between gap-4 px-6 py-4 sm:px-8">
            <div className="flex items-center gap-3">
              <span className="grid size-9 place-items-center rounded-xl bg-[linear-gradient(135deg,var(--loader-a),var(--loader-b))] shadow-[0_6px_18px_-6px_var(--loader-glow)]">
                <Gamepad2 className="size-5 text-white" strokeWidth={2} />
              </span>
              <span className="flex flex-col leading-none">
                <Wordmark className="text-[16px] text-white" />
                <span className="mt-1 text-[11px] text-white/45">
                  by {AUTHOR}
                  {isDemo() && <span className="ml-1.5 rounded border border-dashed border-white/20 px-1 font-mono text-[9.5px]">demo</span>}
                </span>
              </span>
            </div>
            <nav className="no-drag hidden items-center gap-1 sm:flex">
              <span className="rounded-full bg-white/[0.06] px-3.5 py-1.5 text-[12.5px] font-medium text-white">Story mode</span>
              <span className="px-3.5 py-1.5 text-[12.5px] text-white/40">PS5</span>
            </nav>
            <div className="flex items-center gap-2.5">
              <div className="no-drag flex items-center gap-2 rounded-full border border-white/10 bg-white/[0.04] py-1.5 pr-3.5 pl-1.5">
                <span className="relative grid size-7 place-items-center rounded-full bg-white/[0.06]">
                  <Gamepad2 className={cn('size-3.5', status.ok ? 'text-ok' : 'text-white/60')} strokeWidth={2} />
                  <span className={cn('absolute -right-0.5 -bottom-0.5 size-2 rounded-full ring-2 ring-[#101014]', status.ok ? 'bg-ok' : status.ok === false ? 'bg-bad' : 'bg-white/30')} />
                </span>
                <span className="hidden text-[12px] text-white/70 md:inline">{status.text}</span>
              </div>
              <WindowControls />
            </div>
          </header>

          {/* Centre: a line of pitch, then the cover-flow of what you can edit. */}
          <div className="relative flex min-h-0 flex-1 flex-col items-center justify-center gap-4 px-4 pt-1 pb-2">
            <div className="text-center">
              <motion.p initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.2 }} className="text-[12px] font-medium tracking-[0.16em] text-[color:var(--loader-a)] uppercase">
                GTA VI · Story save editor
              </motion.p>
              <h1 className="mt-1 text-[clamp(26px,3.4vw,40px)] leading-[1.02] font-semibold tracking-[-0.03em] text-white">
                <BlurText text="Your save. Your rules." />
              </h1>
            </div>

            <Coverflow items={CARDS} active={active} onActive={setActive} onOpen={() => onStart()} className="w-full flex-1" />

            {/* The centre card's name + blurb, swapped as you move. */}
            <div className="flex min-h-[52px] flex-col items-center gap-1 text-center">
              <motion.div key={card.key} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.3 }} className="flex flex-col items-center gap-1">
                <span className="text-[16px] font-semibold text-white">{card.label}</span>
                <span className="max-w-[52ch] text-[12.5px] leading-snug text-white/55">{card.blurb}</span>
              </motion.div>
              <div className="mt-1">
                <CoverDots n={CARDS.length} active={active} onActive={setActive} />
              </div>
            </div>
          </div>

          {/* Bottom bar: the readiness ring on the left, the one big action on the right. */}
          <footer className="relative flex items-center justify-between gap-4 border-t border-white/[0.07] px-6 py-4 sm:px-8">
            <div className="flex items-center gap-3.5">
              <Ring value={ready} total={checks.length} />
              <div className="flex flex-col leading-tight">
                <span className="text-[13.5px] font-medium text-white">{ready === checks.length ? 'Ready to edit' : started ? 'Almost there' : 'Setup'}</span>
                <span className="text-[12px] text-white/50">{ready} of {checks.length} steps ready</span>
              </div>
            </div>
            <motion.button
              type="button"
              onClick={onStart}
              disabled={!state && !offline}
              whileTap={{ scale: 0.97 }}
              className="group relative flex items-center gap-2.5 overflow-hidden rounded-full bg-[linear-gradient(135deg,var(--loader-a),var(--loader-b))] px-7 py-3.5 text-[15px] font-semibold text-white shadow-[0_14px_36px_-12px_var(--loader-glow)] transition-all hover:shadow-[0_18px_44px_-10px_var(--loader-glow)] disabled:opacity-40 disabled:shadow-none"
            >
              <span className="absolute inset-0 -translate-x-full bg-gradient-to-r from-transparent via-white/25 to-transparent transition-transform duration-700 group-hover:translate-x-full" />
              {started ? 'Continue' : 'Get started'}
              <ArrowRight className="size-[18px]" strokeWidth={2.25} />
            </motion.button>
          </footer>
        </motion.section>

        <p className="mt-3 max-w-[90ch] px-4 text-center text-[11px] leading-relaxed text-white/35">
          Based on Save Garage by NotHGM. A modified version, not the official Save Garage, and not made or supported by NotHGM. Story mode only; GTA Online is
          never touched. Not affiliated with Rockstar Games or Sony Interactive Entertainment.
        </p>
      </div>
    </div>
  );
}

/** The circular readiness ring: a violet→magenta arc that fills as more of the setup is done. */
function Ring({ value, total }: { value: number; total: number }) {
  const r = 20;
  const c = 2 * Math.PI * r;
  const pct = total ? value / total : 0;
  return (
    <span className="relative grid size-[52px] place-items-center">
      <svg viewBox="0 0 48 48" className="size-full -rotate-90">
        <defs>
          <linearGradient id="ring-grad" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="var(--loader-a)" />
            <stop offset="100%" stopColor="var(--loader-b)" />
          </linearGradient>
        </defs>
        <circle cx="24" cy="24" r={r} fill="none" stroke="rgba(255,255,255,0.1)" strokeWidth="3.5" />
        <motion.circle
          cx="24"
          cy="24"
          r={r}
          fill="none"
          stroke="url(#ring-grad)"
          strokeWidth="3.5"
          strokeLinecap="round"
          strokeDasharray={c}
          initial={{ strokeDashoffset: c }}
          animate={{ strokeDashoffset: c * (1 - pct) }}
          transition={{ duration: 0.9, ease: [0.2, 0.7, 0.2, 1] }}
          style={{ filter: 'drop-shadow(0 0 5px var(--loader-glow))' }}
        />
      </svg>
      <span className="absolute inset-0 grid place-items-center">
        {pct === 1 ? <BadgeCheck className="size-5 text-ok" strokeWidth={2.25} /> : <span className="tabular text-[13px] font-semibold text-white">{value}</span>}
      </span>
    </span>
  );
}

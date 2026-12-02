import { ArrowLeft, Check, ChevronRight, Download, Gamepad2, Link2, ListChecks, LogIn, Pencil, Upload } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useState, type ReactNode } from 'react';
import { cn } from '../lib/cn';
import { useEngine } from '../lib/engine';
import { isDemo } from '../lib/sg';
import { Credits } from './Credits';
import { MusicToggle } from './MusicToggle';
import { UpdateButton } from './UpdateButton';
import { Button } from './ui';

export const APP_NAME = 'Sidesave';

export const STEPS = [
  { label: 'Connect', icon: Gamepad2 },
  { label: 'Sign in', icon: LogIn },
  { label: 'Pair', icon: Link2 },
  { label: 'Copy', icon: Download },
  { label: 'Choose', icon: ListChecks },
  { label: 'Edit', icon: Pencil },
  { label: 'Send', icon: Upload },
] as const;

export function Mark({ className }: { className?: string }) {
  // Two stacked slots: your save stays put, the copy sits beside it.
  return (
    <svg viewBox="0 0 24 24" className={cn('size-[22px]', className)} aria-hidden="true">
      <rect x="3" y="5.5" width="11" height="14" rx="2.5" fill="none" stroke="currentColor" strokeWidth="1.75" />
      <rect x="10" y="3.5" width="11" height="14" rx="2.5" fill="var(--primary)" />
    </svg>
  );
}

/** Full-window still from the game behind each step, slowly drifting, darkened toward the content side. */
export function Scene({ image }: { image: string }) {
  return (
    <div className="pointer-events-none fixed inset-0 -z-10 overflow-hidden bg-background" aria-hidden="true">
      <AnimatePresence initial={false}>
        <motion.div
          key={image}
          className="absolute inset-0"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 1.1, ease: 'easeOut' }}
        >
          <img src={`art/${image}`} alt="" className="drift absolute inset-0 size-full object-cover" />
        </motion.div>
      </AnimatePresence>
      <div className="absolute inset-0 bg-[linear-gradient(100deg,rgb(7_8_10/0.97)_0%,rgb(7_8_10/0.9)_38%,rgb(7_8_10/0.62)_70%,rgb(7_8_10/0.5)_100%)]" />
      <div className="absolute inset-0 bg-[radial-gradient(120%_80%_at_90%_0%,rgb(255_122_77/0.16),transparent_55%)]" />
      <div className="absolute inset-x-0 bottom-0 h-1/3 bg-gradient-to-t from-background to-transparent" />
    </div>
  );
}

function Stepper({ step }: { step: number }) {
  return (
    <ol className="hidden items-center gap-1 lg:flex" aria-label="Steps">
      {STEPS.map(({ label, icon: Icon }, i) => {
        const done = i < step;
        const now = i === step;
        return (
          <li key={label} className="flex items-center gap-1" aria-current={now ? 'step' : undefined}>
            <span
              className={cn(
                'relative flex h-8 items-center gap-1.5 rounded-full px-3 text-[12.5px] transition-colors',
                now ? 'text-primary-foreground' : done ? 'text-foreground' : 'text-muted-foreground',
              )}
            >
              {now && (
                <motion.span
                  layoutId="step-pill"
                  className="absolute inset-0 rounded-full bg-primary shadow-[0_6px_22px_-8px_rgb(255_122_77/0.9)]"
                  transition={{ type: 'spring', stiffness: 380, damping: 32 }}
                />
              )}
              <span className="relative flex items-center gap-1.5">
                {done ? <Check className="size-3.5 text-ok" strokeWidth={3} /> : <Icon className="size-3.5" />}
                <span className={cn(!now && 'hidden xl:inline')}>{label}</span>
              </span>
            </span>
            {i < STEPS.length - 1 && <span className={cn('h-px w-3', i < step ? 'bg-ok/60' : 'bg-line-strong')} />}
          </li>
        );
      })}
    </ol>
  );
}

export function TopBar({ step }: { step?: number }) {
  const { state, offline } = useEngine();
  const [credits, setCredits] = useState(false);
  const ps5 = state?.console;
  return (
    <header className="relative z-10 flex h-16 shrink-0 items-center justify-between gap-4 border-b border-white/[0.06] bg-background/40 px-5 backdrop-blur-xl">
      <Credits open={credits} onClose={() => setCredits(false)} />
      <div className="flex min-w-0 items-center gap-2.5">
        <Mark />
        <span className="font-heading text-[17px] font-semibold tracking-[-0.01em]">{APP_NAME}</span>
        {isDemo() && (
          <span className="ml-1 rounded-md border border-dashed border-line-strong px-1.5 py-0.5 font-mono text-[11px] text-muted-foreground">
            demo
          </span>
        )}
      </div>

      {step !== undefined && <Stepper step={step} />}

      <div className="flex items-center gap-2 text-[13px] text-muted-foreground">
        <UpdateButton />
        <span
          className={cn(
            'hidden items-center gap-2 rounded-full border px-3 py-1.5 sm:flex',
            ps5 ? 'border-ok/25 bg-ok-soft text-foreground' : 'border-line bg-white/[0.04]',
          )}
        >
          <span className="relative flex size-2">
            {ps5 && <span className="absolute inset-0 animate-ping rounded-full bg-ok/70" />}
            <span className={cn('relative size-2 rounded-full', offline ? 'bg-bad' : ps5 ? 'bg-ok' : 'bg-line-strong')} />
          </span>
          {offline ? 'Engine not running' : ps5 ? `${ps5.name}` : 'No PS5'}
        </span>
        <MusicToggle />
        <button type="button" onClick={() => setCredits(true)} className="rounded-full px-3 py-1.5 hover:bg-white/[0.07] hover:text-foreground">
          Credits
        </button>
      </div>
    </header>
  );
}

type StepProps = {
  title: string;
  eyebrow?: string;
  lead?: ReactNode;
  children?: ReactNode;
  aside?: ReactNode;
  onBack?: () => void;
  primary?: ReactNode;
  footerNote?: ReactNode;
  wide?: boolean;
};

const rise = {
  initial: { opacity: 0, y: 14 },
  animate: { opacity: 1, y: 0 },
  transition: { duration: 0.45, ease: [0.2, 0.7, 0.2, 1] as const },
};

/** Words on the left over the scene, the thing you act on to the right on a frosted panel. */
export function Step({ title, eyebrow, lead, children, aside, onBack, primary, footerNote, wide }: StepProps) {
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="min-h-0 flex-1 overflow-y-auto">
        <div
          className={cn(
            'mx-auto grid w-full max-w-[1120px] gap-x-14 gap-y-10 px-6 py-10 sm:px-12 sm:py-14',
            !wide && 'lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]',
            wide && 'max-w-[1280px]',
          )}
        >
          <motion.div {...rise} className="flex min-w-0 flex-col gap-4">
            {eyebrow && <span className="text-[12px] font-medium tracking-[0.14em] text-primary uppercase">{eyebrow}</span>}
            <h1 className="text-[38px] leading-[1.05] font-semibold tracking-[-0.03em] drop-shadow-[0_2px_18px_rgb(0_0_0/0.6)]">{title}</h1>
            {lead && <p className="max-w-[54ch] text-[16px] leading-relaxed text-foreground/75">{lead}</p>}
            {children && <div className="mt-4 min-w-0">{children}</div>}
          </motion.div>
          {aside && (
            <motion.div {...rise} transition={{ ...rise.transition, delay: 0.08 }} className="min-w-0">
              {aside}
            </motion.div>
          )}
        </div>
      </div>
      <footer className="shrink-0 border-t border-white/[0.06] bg-background/55 backdrop-blur-xl">
        <div className={cn('mx-auto flex w-full max-w-[1120px] items-center justify-between gap-4 px-6 py-4 sm:px-12', wide && 'max-w-[1280px]')}>
          <div className="flex min-w-0 items-center gap-4">
            {onBack ? (
              <Button variant="ghost" onClick={onBack} className="-ml-3 px-3">
                <ArrowLeft className="size-4" />
                Back
              </Button>
            ) : (
              <span />
            )}
            {footerNote && <span className="hidden truncate text-[13px] text-muted-foreground md:inline">{footerNote}</span>}
          </div>
          {primary}
        </div>
      </footer>
    </div>
  );
}

export function Numbered({ items }: { items: ReactNode[] }) {
  return (
    <ol className="flex flex-col gap-3">
      {items.map((item, i) => (
        <motion.li
          key={i}
          initial={{ opacity: 0, x: -8 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ delay: 0.12 + i * 0.06, duration: 0.35 }}
          className="flex gap-4 rounded-xl border border-white/[0.06] bg-black/25 p-4 backdrop-blur-sm"
        >
          <span className="tabular grid size-6 shrink-0 place-items-center rounded-full bg-white/[0.08] font-mono text-[12px] text-foreground/80">
            {i + 1}
          </span>
          <div className="min-w-0 pt-0.5 text-[15px] leading-relaxed">{item}</div>
        </motion.li>
      ))}
    </ol>
  );
}

export function PathChips({ parts }: { parts: string[] }) {
  return (
    <span className="flex flex-wrap items-center gap-1">
      {parts.map((p, i) => (
        <span key={p + i} className="flex items-center gap-1">
          <span className="inline-flex h-8 items-center rounded-lg border border-line bg-white/[0.06] px-3 text-[13.5px] whitespace-nowrap">
            {p}
          </span>
          {i < parts.length - 1 && <ChevronRight className="size-3.5 text-muted-foreground" />}
        </span>
      ))}
    </span>
  );
}

export function ErrorNote({ children }: { children: ReactNode }) {
  return <p className="rounded-xl border border-bad/25 bg-bad-soft px-4 py-3 text-[14px] leading-relaxed text-bad">{children}</p>;
}

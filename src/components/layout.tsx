import { ArrowLeft, ChevronRight } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import type { ReactNode } from 'react';
import { cn } from '../lib/cn';
import { Button } from './ui';

export const APP_NAME = 'Sidesave';

/** The app's own icon (build-resources/icon.png, copied to public/icon.png): your save and the copy beside it. */
export function Mark({ className }: { className?: string }) {
  return <img src="icon.png" alt="" draggable={false} className={cn('size-[24px] rounded-[7px] ring-1 ring-white/10', className)} />;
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

/** The slim bar over the content: where you are, and the context that matters on this screen. */
export function Header({ index, title, sub, right }: { index?: number; title: string; sub?: ReactNode; right?: ReactNode }) {
  return (
    <header className="relative z-10 flex h-14 shrink-0 items-center gap-4 border-b border-white/[0.06] bg-background/35 px-6 backdrop-blur-xl sm:px-8">
      <div className="flex min-w-0 items-center gap-3">
        {index !== undefined && (
          <span className="tabular rounded-md bg-white/[0.06] px-1.5 py-0.5 font-mono text-[11px] text-muted-foreground">
            {String(index + 1).padStart(2, '0')}
            <span className="opacity-50">/07</span>
          </span>
        )}
        <span className="font-heading text-[15px] font-semibold tracking-[-0.01em] whitespace-nowrap">{title}</span>
        {sub && <span className="hidden truncate text-[13px] text-muted-foreground md:inline">{sub}</span>}
      </div>
      {right && <div className="ml-auto flex min-w-0 items-center gap-2">{right}</div>}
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
  /** Dashboard screens: a smaller title and less space above it, so the content starts higher. */
  compact?: boolean;
  /** Something that sits on the title's line, at the right (a switch that changes the whole screen). */
  titleAside?: ReactNode;
};

const rise = {
  initial: { opacity: 0, y: 14 },
  animate: { opacity: 1, y: 0 },
  transition: { duration: 0.45, ease: [0.2, 0.7, 0.2, 1] as const },
};

/** Words on the left over the scene, the thing you act on to the right on a frosted panel. */
export function Step({ title, eyebrow, lead, children, aside, onBack, primary, footerNote, wide, compact, titleAside }: StepProps) {
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="@container min-h-0 flex-1 overflow-y-auto">
        <div
          className={cn(
            'mx-auto grid w-full max-w-[1120px] gap-x-12 gap-y-10 px-6 sm:px-10',
            compact ? 'py-7' : 'py-10 sm:py-12',
            !wide && '@4xl:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]',
            wide && 'max-w-[1360px]',
          )}
        >
          <motion.div {...rise} className="flex min-w-0 flex-col gap-4">
            {eyebrow && <span className="text-[12px] font-medium tracking-[0.14em] text-primary uppercase">{eyebrow}</span>}
            <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
              <h1
                className={cn(
                  'leading-[1.05] font-semibold tracking-[-0.03em] drop-shadow-[0_2px_18px_rgb(0_0_0/0.6)]',
                  compact ? 'text-[26px]' : 'text-[34px]',
                )}
              >
                {title}
              </h1>
              {titleAside}
            </div>
            {lead && <p className="max-w-[54ch] text-[16px] leading-relaxed text-foreground/75">{lead}</p>}
            {children && <div className={cn('min-w-0', compact ? 'mt-1' : 'mt-4')}>{children}</div>}
          </motion.div>
          {aside && (
            <motion.div {...rise} transition={{ ...rise.transition, delay: 0.08 }} className="min-w-0">
              {aside}
            </motion.div>
          )}
        </div>
      </div>
      <footer className="shrink-0 border-t border-white/[0.06] bg-background/55 backdrop-blur-xl">
        <div className={cn('mx-auto flex w-full max-w-[1120px] items-center justify-between gap-4 px-6 py-3.5 sm:px-10', wide && 'max-w-[1360px]')}>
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

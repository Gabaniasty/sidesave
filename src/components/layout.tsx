import { ArrowLeft, ChevronRight } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { createContext, useContext, type ReactNode } from 'react';
import { cn } from '../lib/cn';
import { Button } from './ui';

export const APP_NAME = 'GTA 6 Unlocks';
export const AUTHOR = 'JTA2K';

/** The app's own icon (build-resources/icon.png, copied to public/icon.png): your save and the copy beside it. */
export function Mark({ className }: { className?: string }) {
  return <img src="icon.png" alt="" draggable={false} className={cn('size-[24px] rounded-[7px] ring-1 ring-tint/10', className)} />;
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
      <div className="absolute inset-0" style={{ background: 'var(--scene-wash)' }} />
      <div className="absolute inset-0" style={{ background: 'var(--scene-glow)' }} />
      <div className="absolute inset-x-0 bottom-0 h-1/3 bg-gradient-to-t from-background to-transparent" />
    </div>
  );
}

/** Which step the screen on show is, so every Step frame can number itself (set by App). */
export const StepCtx = createContext<{ n?: number; label?: string }>({});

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
  /** A smaller title, for screens where the content matters more than the words. */
  compact?: boolean;
  /** Something on the title's line, at the right. */
  titleAside?: ReactNode;
};

/**
 * Every setup step is one window over the scene: the step's number and title on top, what to do on the left, the
 * thing you act on to the right (below it in a narrow window), and the way on in a footer that never scrolls away.
 */
export function Step({ title, eyebrow, lead, children, aside, onBack, primary, footerNote, wide, compact, titleAside }: StepProps) {
  const { n, label } = useContext(StepCtx);
  return (
    <div className="@container flex min-h-0 flex-1 items-center justify-center p-3 sm:p-6 lg:p-10">
      <motion.section
        initial={{ opacity: 0, y: 18, scale: 0.985 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ duration: 0.5, ease: [0.2, 0.7, 0.2, 1] }}
        className={cn('glass flex max-h-full w-full flex-col overflow-hidden rounded-[26px]', wide ? 'max-w-[1400px]' : 'max-w-[1120px]')}
      >
        <div className="min-h-0 flex-1 overflow-y-auto">
          <header className={cn('flex flex-wrap items-end justify-between gap-x-8 gap-y-4 px-6 sm:px-9', compact ? 'pt-6 pb-5' : 'pt-8 pb-6 sm:pt-10')}>
            <div className="flex min-w-0 flex-col gap-3">
              <span className="flex items-center gap-3 font-mono text-[11px] tracking-[0.16em] uppercase">
                {n !== undefined && <span className="text-primary">{String(n).padStart(2, '0')}</span>}
                {n !== undefined && <span className="h-px w-6 bg-line-strong" />}
                <span className="text-muted-foreground">{eyebrow ?? label}</span>
              </span>
              <h1 className={cn('leading-[1.04] font-semibold tracking-[-0.035em]', compact ? 'text-[26px] sm:text-[30px]' : 'text-[30px] sm:text-[40px]')}>{title}</h1>
              {lead && <p className="max-w-[62ch] text-[15.5px] leading-relaxed text-foreground/75">{lead}</p>}
            </div>
            {titleAside}
          </header>
          {(children || aside) && (
            <div className={cn('grid border-t border-line', children && aside && '@4xl:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)]')}>
              {children && <div className="min-w-0 px-6 py-6 sm:px-9 sm:py-8">{children}</div>}
              {aside && (
                <div className={cn('min-w-0 px-6 py-6 sm:px-9 sm:py-8', children && 'border-t border-line bg-tint/[0.025] @4xl:border-t-0 @4xl:border-l')}>{aside}</div>
              )}
            </div>
          )}
        </div>
        <footer className="flex shrink-0 items-center justify-between gap-4 border-t border-line bg-tint/[0.03] px-4 py-3 sm:px-6">
          <div className="flex min-w-0 items-center gap-4">
            {onBack ? (
              <Button variant="ghost" onClick={onBack} className="px-3">
                <ArrowLeft className="size-4" />
                Back
              </Button>
            ) : (
              <span />
            )}
            {footerNote && <span className="hidden truncate text-[13px] text-muted-foreground md:inline">{footerNote}</span>}
          </div>
          {primary}
        </footer>
      </motion.section>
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
          className="flex gap-4 rounded-xl border border-line bg-tint/[0.03] p-4"
        >
          <span className="tabular grid size-6 shrink-0 place-items-center rounded-full bg-tint/[0.08] font-mono text-[12px] text-foreground/80">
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
          <span className="inline-flex h-8 items-center rounded-lg border border-line bg-tint/[0.06] px-3 text-[13.5px] whitespace-nowrap">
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

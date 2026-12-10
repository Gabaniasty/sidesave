import { ArrowLeft, ChevronRight } from 'lucide-react';
import { motion } from 'motion/react';
import { createContext, useContext, type ReactNode } from 'react';
import { cn } from '../lib/cn';
import { Button } from './ui';

export const APP_NAME = 'GTA 6 Unlocks';
export const AUTHOR = 'JTA2K';

/** The app's name as its only mark: wide, heavy capitals, "6" in the accent. `short` is for the icons-only sidebar. */
export function Wordmark({ short, className }: { short?: boolean; className?: string }) {
  return (
    <span className={cn('font-display leading-none font-extrabold tracking-[-0.01em] whitespace-nowrap uppercase', className)}>
      GTA <span className="text-primary">6</span>
      {!short && ' Unlocks'}
    </span>
  );
}

/** Which step the screen on show is, so every Step frame can number itself (set by App). */
export const StepCtx = createContext<{ n?: number; total?: number; label?: string }>({});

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
 * Every setup step fills the content panel: a compact header (which step, the title, one line of why), what to do on
 * the left and the thing you act on to the right (below it in a narrow window), and the way on in a footer that
 * never scrolls away. Kept short so a step fits a normal window without scrolling.
 */
export function Step({ title, eyebrow, lead, children, aside, onBack, primary, footerNote, wide, compact, titleAside }: StepProps) {
  const { n, total = 8, label } = useContext(StepCtx);
  return (
    <div className="@container flex min-h-0 flex-1 flex-col">
      <div className="min-h-0 flex-1 overflow-y-auto">
        <div className={cn('mx-auto flex w-full flex-col px-6 sm:px-9', compact ? 'gap-[clamp(14px,2.4vh,20px)] py-[clamp(14px,2.8vh,24px)]' : 'gap-[clamp(16px,3vh,28px)] pt-[clamp(16px,3.4vh,36px)] pb-[clamp(12px,2vh,24px)]', wide ? 'max-w-[1400px]' : 'max-w-[1180px]')}>
          <motion.header {...rise} className="flex flex-wrap items-end justify-between gap-x-8 gap-y-4">
            <div className="flex min-w-0 flex-col gap-[clamp(4px,0.9vh,8px)]">
              <span className="text-[12.5px] font-medium text-primary">
                {n !== undefined ? `Step ${n} of ${total}` : null}
                {n !== undefined && (eyebrow || label) ? <span className="text-muted-foreground"> · {eyebrow ?? label}</span> : !n && (eyebrow ?? label)}
              </span>
              <h1 className={cn('leading-[1.08] font-semibold tracking-[-0.025em]', compact ? 'text-[24px]' : 'text-[28px] sm:text-[32px]')}>{title}</h1>
              {lead && <p className="max-w-[68ch] text-[15px] leading-relaxed text-muted-foreground">{lead}</p>}
            </div>
            {titleAside}
          </motion.header>
          {(children || aside) && (
            <div className={cn('grid gap-6', children && aside && '@4xl:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)] @4xl:gap-8')}>
              {children && (
                <motion.div {...rise} transition={{ ...rise.transition, delay: 0.05 }} className="min-w-0">
                  {children}
                </motion.div>
              )}
              {aside && (
                <motion.div {...rise} transition={{ ...rise.transition, delay: 0.1 }} className="min-w-0">
                  {aside}
                </motion.div>
              )}
            </div>
          )}
        </div>
      </div>
      <footer className="flex shrink-0 items-center justify-between gap-4 border-t border-line px-4 py-3 sm:px-6">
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
    </div>
  );
}

const rise = {
  initial: { opacity: 0, y: 10 },
  animate: { opacity: 1, y: 0 },
  transition: { duration: 0.35, ease: [0.2, 0.7, 0.2, 1] as const },
};

export function Numbered({ items, start = 1 }: { items: ReactNode[]; start?: number }) {
  return (
    <ol className="flex flex-col gap-[clamp(6px,1vh,8px)]">
      {items.map((item, i) => (
        <motion.li
          key={i}
          initial={{ opacity: 0, x: -8 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ delay: 0.12 + i * 0.06, duration: 0.35 }}
          className="flex gap-3.5 rounded-xl frost border border-line px-4 py-[clamp(9px,1.6vh,14px)]"
        >
          <span className="tabular grid size-6 shrink-0 place-items-center rounded-full bg-tint/[0.08] font-mono text-[12px] text-foreground/80">
            {i + start}
          </span>
          <div className="min-w-0 pt-0.5 text-[15px] leading-[1.55]">{item}</div>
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
          <span className="inline-flex h-7 items-center rounded-lg border border-line bg-tint/[0.06] px-2.5 text-[13px] whitespace-nowrap">
            {p}
          </span>
          {i < parts.length - 1 && <ChevronRight className="size-3.5 text-muted-foreground" />}
        </span>
      ))}
    </span>
  );
}

export function ErrorNote({ children }: { children: ReactNode }) {
  return <p className="rounded-xl border border-bad/25 bg-bad-soft px-4 py-3 text-[13.5px] leading-relaxed text-bad">{children}</p>;
}

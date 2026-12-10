/**
 * Calm's page kit (0.5.0): the building blocks every screen is made of, so each screen can have its own layout while
 * all of them feel like one app.
 *
 *   Page      the screen: mono eyebrow, title, one line of why, actions at the right; body scrolls; optional footer
 *   Section   a titled group inside a page
 *   Card      a white card with a hairline (interactive: lifts on hover)
 *   Row       a list row: icon well, title, meta, and whatever sits at the right (progress, chip, button)
 *   Chip      a status chip: icon + words in a soft colour ("Interviewing", "Ready")
 *   Stepper   a vertical timeline: done / now / next / blocked, each with body and action
 *   Callout   a note in a soft colour with an icon, a title and an action
 *   Hero      a centred big state: success, empty, waiting
 *   Path      the PS5 menu path, as small chips with chevrons
 *   Code      a big mono code to type somewhere else, one box per character
 */
import { ArrowLeft, Check, ChevronRight, type LucideIcon } from 'lucide-react';
import { motion } from 'motion/react';
import { useContext, type ReactNode } from 'react';
import { StepCtx } from '../components/layout';
import { Button, IconWell } from '../components/ui';
import { cn } from '../lib/cn';
import { Ring } from './Loader';
import { page, rise, stagger } from './motion';

type Tone = 'neutral' | 'select' | 'ok' | 'warn' | 'bad';

export function Page({
  eyebrow,
  title,
  subtitle,
  actions,
  children,
  footer,
  width = 'lg',
  center,
}: {
  eyebrow?: ReactNode;
  title: ReactNode;
  subtitle?: ReactNode;
  actions?: ReactNode;
  children?: ReactNode;
  footer?: ReactNode;
  width?: 'sm' | 'md' | 'lg' | 'xl';
  /** Title and body centred (single-purpose screens). */
  center?: boolean;
}) {
  const { n, total = 8 } = useContext(StepCtx);
  const max = { sm: 'max-w-[560px]', md: 'max-w-[760px]', lg: 'max-w-[1080px]', xl: 'max-w-[1320px]' }[width];
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="min-h-0 flex-1 overflow-y-auto">
        <motion.div variants={page} initial="initial" animate="enter" className={cn('mx-auto flex w-full flex-col gap-6 px-6 pt-7 pb-8 sm:px-10', max)}>
          <motion.header variants={rise} className={cn('flex flex-wrap items-end justify-between gap-x-6 gap-y-3', center && 'flex-col items-center text-center')}>
            <div className={cn('flex min-w-0 flex-col gap-1.5', center && 'items-center')}>
              {(eyebrow || n !== undefined) && (
                <span className="eyebrow text-muted-foreground">{eyebrow ?? `Step ${n} of ${total}`}</span>
              )}
              <h1 className="text-[26px] leading-[1.15] font-semibold tracking-[-0.025em]">{title}</h1>
              {subtitle && <p className={cn('max-w-[62ch] text-[14.5px] leading-relaxed text-muted-foreground', center && 'mx-auto')}>{subtitle}</p>}
            </div>
            {actions && <div className="flex shrink-0 items-center gap-2">{actions}</div>}
          </motion.header>
          {children}
        </motion.div>
      </div>
      {footer}
    </div>
  );
}

/** The footer bar: Back on the left, a short note, the one thing to do next on the right. Never scrolls away. */
export function PageFooter({ onBack, note, primary }: { onBack?: () => void; note?: ReactNode; primary?: ReactNode }) {
  return (
    <footer className="flex shrink-0 items-center justify-between gap-4 border-t border-line bg-panel/80 px-4 py-3 backdrop-blur sm:px-6">
      <div className="flex min-w-0 items-center gap-3">
        {onBack ? (
          <Button variant="ghost" size="sm" onClick={onBack}>
            <ArrowLeft className="size-4" />
            Back
          </Button>
        ) : (
          <span />
        )}
        {note && <span className="hidden truncate text-[13px] text-muted-foreground md:inline">{note}</span>}
      </div>
      {primary}
    </footer>
  );
}

export function Section({ title, action, children, className }: { title?: ReactNode; action?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <motion.section variants={rise} className={cn('flex flex-col gap-3', className)}>
      {(title || action) && (
        <div className="flex items-center justify-between gap-3">
          {title && <h2 className="text-[15px] font-semibold tracking-[-0.01em]">{title}</h2>}
          {action}
        </div>
      )}
      {children}
    </motion.section>
  );
}

export function Card({ children, className, interactive, onClick, active }: { children: ReactNode; className?: string; interactive?: boolean; onClick?: () => void; active?: boolean }) {
  const C = onClick ? motion.button : motion.div;
  return (
    <C
      type={onClick ? 'button' : undefined}
      onClick={onClick}
      variants={rise}
      className={cn(
        'rounded-2xl border bg-panel text-left shadow-[var(--glass-shadow)]',
        active ? 'border-primary ring-4 ring-select-soft' : 'border-line',
        (interactive || onClick) && 'transition-[box-shadow,border-color,transform] duration-300 hover:-translate-y-0.5 hover:border-line-strong hover:shadow-[var(--lift-2)]',
        className,
      )}
    >
      {children}
    </C>
  );
}

/** A group of Rows in one bordered card, separated by hairlines. */
export function RowList({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <motion.div variants={stagger(0.04)} className={cn('flex flex-col gap-2 rounded-2xl border border-line bg-subtle/60 p-2', className)}>
      {children}
    </motion.div>
  );
}

export function Row({
  icon: Icon,
  tone = 'neutral',
  title,
  meta,
  right,
  below,
  onClick,
  active,
  busy,
  disabled,
}: {
  icon?: LucideIcon;
  tone?: Tone;
  title: ReactNode;
  meta?: ReactNode;
  right?: ReactNode;
  /** Full-width content under the row (a progress bar, details). */
  below?: ReactNode;
  onClick?: () => void;
  active?: boolean;
  busy?: boolean;
  disabled?: boolean;
}) {
  const C = onClick ? motion.button : motion.div;
  return (
    <C
      type={onClick ? 'button' : undefined}
      onClick={onClick}
      disabled={disabled}
      variants={rise}
      className={cn(
        'flex w-full flex-col gap-3 rounded-xl border bg-panel p-3 text-left transition-[border-color,box-shadow,background-color] duration-300',
        active ? 'border-primary ring-4 ring-select-soft' : 'border-line',
        onClick && !disabled && 'hover:border-line-strong hover:shadow-[var(--lift-1)]',
        disabled && 'opacity-55',
      )}
    >
      <span className="flex w-full items-center gap-3">
        {Icon && <IconWell tone={tone}>{busy ? <Ring className="size-[18px]" /> : <Icon />}</IconWell>}
        <span className="flex min-w-0 flex-1 flex-col gap-0.5">
          <span className="truncate text-[14px] font-medium">{title}</span>
          {meta && <span className="truncate text-[12.5px] text-muted-foreground">{meta}</span>}
        </span>
        {right && <span className="flex shrink-0 items-center gap-2">{right}</span>}
      </span>
      {below}
    </C>
  );
}

export function Chip({ icon: Icon, tone = 'select', children, className }: { icon?: LucideIcon; tone?: Tone; children: ReactNode; className?: string }) {
  return (
    <span
      className={cn(
        'inline-flex h-6 shrink-0 items-center gap-1.5 rounded-md px-2 text-[12px] font-medium whitespace-nowrap',
        tone === 'neutral' && 'bg-tint/[0.06] text-muted-foreground',
        tone === 'select' && 'bg-select-soft text-select',
        tone === 'ok' && 'bg-ok-soft text-ok',
        tone === 'warn' && 'bg-warn-soft text-warn',
        tone === 'bad' && 'bg-bad-soft text-bad',
        className,
      )}
    >
      {Icon && <Icon className="size-3.5" />}
      {children}
    </span>
  );
}

export type StepState = 'done' | 'now' | 'next' | 'blocked';

/** A vertical timeline. Each step: a dot on a line, the title, a body when it's the one to do, and an action. */
export function Stepper({
  steps,
}: {
  steps: { key: string; title: ReactNode; body?: ReactNode; state: StepState; action?: ReactNode; busy?: boolean }[];
}) {
  return (
    <motion.ol variants={stagger(0.06)} className="relative flex flex-col">
      {steps.map((s, i) => {
        const last = i === steps.length - 1;
        return (
          <motion.li key={s.key} variants={rise} className="relative flex gap-4 pb-5 last:pb-0">
            {!last && <span className={cn('absolute top-8 bottom-1 left-[13px] w-px', s.state === 'done' ? 'bg-ok/50' : 'bg-line-strong')} aria-hidden="true" />}
            <span
              className={cn(
                'relative z-10 grid size-7 shrink-0 place-items-center rounded-full border text-[12px] font-semibold transition-colors duration-300',
                s.state === 'done' && 'border-transparent bg-ok text-on-status',
                s.state === 'now' && 'border-primary bg-panel text-primary ring-4 ring-select-soft',
                s.state === 'next' && 'border-line-strong bg-panel text-faint',
                s.state === 'blocked' && 'border-warn/40 bg-warn-soft text-warn',
              )}
            >
              {s.busy ? <Ring className="size-3.5" /> : s.state === 'done' ? <Check className="size-3.5" strokeWidth={3} /> : i + 1}
            </span>
            <div className={cn('flex min-w-0 flex-1 flex-col gap-2 pt-0.5', s.state === 'next' && 'opacity-60')}>
              <div className="flex flex-wrap items-start justify-between gap-x-3 gap-y-2">
                <span className={cn('text-[14.5px] font-medium', s.state === 'done' && 'text-muted-foreground')}>{s.title}</span>
                {s.action}
              </div>
              {s.body && (s.state === 'now' || s.state === 'blocked') && <div className="text-[13.5px] leading-relaxed text-muted-foreground">{s.body}</div>}
            </div>
          </motion.li>
        );
      })}
    </motion.ol>
  );
}

export function Callout({ tone = 'select', icon: Icon, title, children, action }: { tone?: Tone; icon?: LucideIcon; title?: ReactNode; children?: ReactNode; action?: ReactNode }) {
  return (
    <motion.div
      variants={rise}
      className={cn(
        'flex items-start gap-3 rounded-xl border px-4 py-3',
        tone === 'neutral' && 'border-line bg-subtle',
        tone === 'select' && 'border-primary/20 bg-select-soft',
        tone === 'ok' && 'border-ok/20 bg-ok-soft',
        tone === 'warn' && 'border-warn/25 bg-warn-soft',
        tone === 'bad' && 'border-bad/25 bg-bad-soft',
      )}
    >
      {Icon && (
        <Icon
          className={cn(
            'mt-0.5 size-4 shrink-0',
            tone === 'select' && 'text-select',
            tone === 'ok' && 'text-ok',
            tone === 'warn' && 'text-warn',
            tone === 'bad' && 'text-bad',
            tone === 'neutral' && 'text-muted-foreground',
          )}
        />
      )}
      <div className="flex min-w-0 flex-1 flex-col gap-1 text-[13.5px] leading-relaxed">
        {title && <span className="font-medium text-foreground">{title}</span>}
        {children && <span className="text-muted-foreground">{children}</span>}
        {action && <div className="pt-1.5">{action}</div>}
      </div>
    </motion.div>
  );
}

export function Hero({ icon: Icon, tone = 'select', title, children, actions }: { icon: LucideIcon; tone?: Tone; title: ReactNode; children?: ReactNode; actions?: ReactNode }) {
  return (
    <motion.div variants={stagger(0.07)} initial="initial" animate="enter" className="flex flex-col items-center gap-4 py-6 text-center">
      <motion.span variants={rise}>
        <IconWell tone={tone} className="size-14 rounded-2xl [&_svg]:size-6">
          <Icon />
        </IconWell>
      </motion.span>
      <motion.h2 variants={rise} className="text-[22px] font-semibold tracking-[-0.02em]">
        {title}
      </motion.h2>
      {children && (
        <motion.div variants={rise} className="max-w-[52ch] text-[14.5px] leading-relaxed text-muted-foreground">
          {children}
        </motion.div>
      )}
      {actions && (
        <motion.div variants={rise} className="flex flex-wrap justify-center gap-2 pt-1">
          {actions}
        </motion.div>
      )}
    </motion.div>
  );
}

export function Path({ parts }: { parts: string[] }) {
  return (
    <span className="flex flex-wrap items-center gap-1">
      {parts.map((p, i) => (
        <span key={p + i} className="flex items-center gap-1">
          <span className="inline-flex h-6 items-center rounded-md border border-line bg-subtle px-2 text-[12.5px] whitespace-nowrap text-foreground">{p}</span>
          {i < parts.length - 1 && <ChevronRight className="size-3.5 text-faint" />}
        </span>
      ))}
    </span>
  );
}

export function Code({ value, className }: { value: string; className?: string }) {
  return (
    <motion.span variants={stagger(0.04)} initial="initial" animate="enter" className={cn('flex flex-wrap justify-center gap-1.5', className)} aria-label={value}>
      {[...value].map((ch, i) =>
        ch === '-' || ch === ' ' ? (
          <span key={i} className="w-2" />
        ) : (
          <motion.span key={i} variants={rise} className="grid h-14 w-11 place-items-center rounded-xl border border-line-strong bg-panel font-mono text-[26px] font-medium shadow-[var(--lift-1)]">
            {ch}
          </motion.span>
        ),
      )}
    </motion.span>
  );
}

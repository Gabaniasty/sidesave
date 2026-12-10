import { ChevronDown, FlaskConical, Info, Search, type LucideIcon } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useId, useState, type ReactNode } from 'react';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { IconWell } from '../../components/ui';
import { Chip } from '../../kit/Page';
import { ease } from '../../kit/motion';
import { cn } from '../../lib/cn';
import type { ArtMap } from '../../lib/art';
import type { Draft, Who } from '../../lib/draft';
import { whoName, WHO } from '../../lib/draft';
import type { Slot } from '../../lib/sg';

export type TabProps = {
  slot: Slot;
  draft: Draft;
  setDraft: (fn: (d: Draft) => Draft) => void;
  safe: boolean;
  art: ArtMap | null;
};

/**
 * While a part of the save is read: soft shapes where the content will be, so the tab keeps its size and the eye
 * knows what's coming. `grid` for picture cards (Garage), `rows` for lists of switches (the default).
 */
export function Loading({ variant = 'rows' }: { variant?: 'rows' | 'grid' }) {
  return (
    <div className="flex flex-col gap-5" role="status" aria-label="Reading this part of the save">
      <span className="sr-only">Reading this part of the save…</span>
      <div className="flex flex-col gap-4 rounded-2xl border border-line bg-panel p-5 shadow-[var(--glass-shadow)]">
        <div className="flex items-center gap-3">
          <div className="skel size-9 rounded-[10px]" />
          <div className="flex flex-1 flex-col gap-2">
            <div className="skel h-4 w-40" />
            <div className="skel h-3 w-[min(420px,70%)] opacity-70" />
          </div>
        </div>
        {variant === 'grid' ? (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            {Array.from({ length: 6 }, (_, i) => (
              <div key={i} className="flex flex-col gap-2.5 rounded-xl border border-line p-2" style={{ opacity: 1 - i * 0.1 }}>
                <div className="skel aspect-[16/9] w-full rounded-lg" />
                <div className="skel mx-1 h-3.5 w-3/4" />
                <div className="skel mx-1 mb-1 h-3 w-1/3 opacity-70" />
              </div>
            ))}
          </div>
        ) : (
          <div className="flex flex-col">
            {Array.from({ length: 4 }, (_, i) => (
              <div key={i} className="flex items-center gap-5 border-b border-line py-3.5 last:border-b-0" style={{ opacity: 1 - i * 0.15 }}>
                <div className="flex flex-1 flex-col gap-2">
                  <div className="skel h-4" style={{ width: `${46 - i * 6}%` }} />
                  <div className="skel h-3 opacity-70" style={{ width: `${70 - i * 8}%` }} />
                </div>
                <div className="skel h-6 w-10 rounded-full" />
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

/** Marks something only shown with Experimental features on: it works in the engine but hasn't been tried on a PS5. */
export function ExperimentalTag({ label = 'Experimental', className }: { label?: string; className?: string }) {
  return (
    <span className={cn('inline-flex h-6 shrink-0 items-center gap-1 rounded-md bg-warn-soft px-2 text-[11.5px] font-medium whitespace-nowrap text-warn', className)}>
      <FlaskConical className="size-3" strokeWidth={2.25} aria-hidden="true" />
      {label}
    </span>
  );
}

export function Unavailable({ why }: { why?: string | null }) {
  return (
    <div className="flex items-start gap-3 rounded-xl border border-dashed border-line-strong bg-subtle/60 px-4 py-3.5 text-[13.5px] leading-relaxed text-muted-foreground">
      <Info className="mt-[3px] size-4 shrink-0 text-faint" strokeWidth={1.75} aria-hidden="true" />
      <span>{why || 'This part of the save can’t be read yet. The rest of the editor still works.'}</span>
    </div>
  );
}

/**
 * One group of picks in a tab: a white card with a hairline, its title, a line of why, and an action at the right
 * (Max all, a search box). `icon` puts the group's icon in a soft well before the title.
 */
export function Section({ title, note, action, icon: Icon, children, className }: { title: ReactNode; note?: ReactNode; action?: ReactNode; icon?: LucideIcon; children: ReactNode; className?: string }) {
  return (
    <section className={cn('flex min-w-0 flex-col gap-4 rounded-2xl border border-line bg-panel p-5 shadow-[var(--glass-shadow)]', className)}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex min-w-0 items-start gap-3">
          {Icon && (
            <IconWell>
              <Icon strokeWidth={1.75} />
            </IconWell>
          )}
          <div className={cn('flex min-w-0 flex-col gap-0.5', Icon && 'pt-0.5')}>
            <h3 className="text-[15px] font-semibold tracking-[-0.01em]">{title}</h3>
            {note && <p className="max-w-[64ch] text-[13px] leading-relaxed text-muted-foreground">{note}</p>}
          </div>
        </div>
        {action}
      </div>
      {children}
    </section>
  );
}

/** Which tabs have their "More options" open: kept for the session, so switching tabs and back leaves it as it was. */
const OPEN = new Set<string>();

/**
 * "Keep all, show less": the picks people use most stay on show, everything else of a tab sits behind this one quiet
 * full-width button. `count` is how many groups are inside; `picked` how many picks were made in there, so nothing
 * chosen is ever out of sight without a word. Opens with a soft height and fade; stays open per tab.
 */
export function MoreOptions({ id, count, picked, children, label = 'More options' }: { id: string; count?: number; picked?: number; children: ReactNode; label?: string }) {
  const [open, setOpen] = useState(() => OPEN.has(id));
  const toggle = () =>
    setOpen((o) => {
      if (o) OPEN.delete(id);
      else OPEN.add(id);
      return !o;
    });
  return (
    <div className="flex flex-col">
      <button
        type="button"
        aria-expanded={open}
        onClick={toggle}
        className={cn(
          'group flex h-11 w-full items-center justify-center gap-2 rounded-xl border text-[13.5px] font-medium transition-[background-color,border-color,color] duration-300',
          open ? 'border-line bg-panel text-foreground' : 'border-line bg-panel/60 text-muted-foreground hover:border-line-strong hover:bg-panel hover:text-foreground',
        )}
      >
        {label}
        {!!count && <span className="tabular font-normal text-faint">· {count}</span>}
        {!!picked && !open && <Chip tone="select">{picked} picked</Chip>}
        <ChevronDown className={cn('size-4 transition-transform duration-300', open && 'rotate-180')} strokeWidth={1.75} />
      </button>
      <AnimatePresence initial={false}>
        {open && (
          <motion.div
            key="more"
            initial={{ height: 0, opacity: 0, overflow: 'hidden' }}
            animate={{ height: 'auto', opacity: 1, transition: { duration: 0.34, ease }, transitionEnd: { overflow: 'visible' } }}
            exit={{ height: 0, opacity: 0, overflow: 'hidden', transition: { duration: 0.24, ease } }}
          >
            <div className="flex flex-col gap-5 pt-5">{children}</div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

/** Lucia or Jason: a small segmented switch with a pill that slides to the one picked. */
export function WhoSwitch({ who, onWho }: { who: Who; onWho: (w: Who) => void }) {
  const uid = useId();
  return (
    <div role="tablist" aria-label="Character" className="inline-flex gap-0.5 rounded-full border border-line bg-tint/[0.04] p-0.5">
      {WHO.map((w) => (
        <button
          key={w}
          role="tab"
          aria-selected={who === w}
          onClick={() => onWho(w)}
          className={cn('relative flex h-8 items-center rounded-full px-4 text-[13px] font-medium transition-colors duration-200', who === w ? 'text-foreground' : 'text-muted-foreground hover:text-foreground')}
        >
          {who === w && <motion.span layoutId={uid} className="absolute inset-0 rounded-full border border-line bg-panel shadow-[var(--lift-1)]" transition={{ type: 'spring', stiffness: 500, damping: 40 }} />}
          <span className="relative">{whoName(w)}</span>
        </button>
      ))}
    </div>
  );
}

export function Chips<T extends string>({ value, options, onChange, label }: { value: T; options: { value: T; label: string; count?: number }[]; onChange: (v: T) => void; label: string }) {
  return (
    <div className="flex flex-wrap gap-1.5" role="group" aria-label={label}>
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          aria-pressed={value === o.value}
          onClick={() => onChange(o.value)}
          className={cn(
            'h-8 rounded-full border px-3 text-[13px] transition-colors duration-200',
            value === o.value ? 'border-transparent bg-select-soft font-medium text-select' : 'border-line text-muted-foreground hover:border-line-strong hover:text-foreground',
          )}
        >
          {o.label}
          {o.count != null && <span className="tabular ml-1.5 opacity-60">{o.count}</span>}
        </button>
      ))}
    </div>
  );
}

export function SearchBox({ value, onChange, placeholder }: { value: string; onChange: (v: string) => void; placeholder: string }) {
  return (
    <label className="relative flex w-full max-w-[300px] items-center">
      <Search className="pointer-events-none absolute left-3 size-4 text-faint" strokeWidth={1.75} aria-hidden="true" />
      <input
        type="search"
        aria-label={placeholder}
        placeholder={placeholder}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="h-9 w-full rounded-full border border-line-strong bg-panel pr-3 pl-9 text-[13.5px] outline-none transition-[border-color,box-shadow] placeholder:text-faint focus:border-primary/60 focus:ring-4 focus:ring-select-soft"
      />
    </label>
  );
}

/** Rows that can be turned on: a label, a note, a state and a switch. */
export function PickRow({
  title,
  note,
  tag,
  on,
  disabled,
  onToggle,
  right,
  why,
}: {
  title: ReactNode;
  note?: ReactNode;
  tag?: ReactNode;
  on: boolean;
  disabled?: boolean;
  onToggle: () => void;
  right?: ReactNode;
  /** Shown under the note while the switch is greyed out: why, and what the player can do. */
  why?: ReactNode;
}) {
  return (
    <div className="flex items-center gap-5 border-b border-line py-3.5 first:pt-1 last:border-b-0 last:pb-1">
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <span className="flex flex-wrap items-center gap-2 text-[14.5px] font-medium">
          {title}
          {tag}
        </span>
        {note && <span className="text-[13px] leading-relaxed text-muted-foreground">{note}</span>}
        {disabled && why && <Why className="mt-0.5">{why}</Why>}
      </div>
      {right}
      <button
        type="button"
        role="switch"
        aria-checked={on}
        disabled={disabled}
        onClick={onToggle}
        className={cn(
          'relative h-6 w-10 shrink-0 rounded-full transition-colors duration-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:opacity-40',
          on ? 'bg-primary' : 'bg-line-strong',
        )}
      >
        <span className={cn('absolute top-0.5 left-0.5 size-5 rounded-full bg-white shadow-[0_1px_2px_rgb(16_24_40/0.2)] transition-transform duration-200', on && 'translate-x-4')} />
        <span className="sr-only">{title}</span>
      </button>
    </div>
  );
}

/**
 * Why something can't be picked, and what the player can do about it, in a line under it. Keep it to one or two short
 * sentences: the reason, then the way out.
 */
export function Why({ children, tone = 'muted', className }: { children: ReactNode; tone?: 'muted' | 'warn'; className?: string }) {
  return (
    <p className={cn('flex items-start gap-2 text-[12.5px] leading-relaxed', tone === 'warn' ? 'text-warn' : 'text-muted-foreground', className)}>
      <Info className="mt-[3px] size-3.5 shrink-0 opacity-80" strokeWidth={2} aria-hidden="true" />
      <span>{children}</span>
    </p>
  );
}

/**
 * The same, as a tooltip over a control that is greyed out. A disabled button gets no pointer events, so the trigger is
 * a wrapper that can be hovered and focused. Without a reason it renders its child as it is.
 */
export function Explain({ why, children, className }: { why?: ReactNode; children: ReactNode; className?: string }) {
  if (!why) return <>{children}</>;
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <span tabIndex={0} className={cn('block rounded-xl outline-none focus-visible:ring-2 focus-visible:ring-ring', className)}>
          {children}
        </span>
      </TooltipTrigger>
      <TooltipContent side="top" sideOffset={6} className="max-w-[280px] text-[12.5px] leading-snug">
        {why}
      </TooltipContent>
    </Tooltip>
  );
}

/* ───────────── The editor's own page kit (0.5.0 second pass): every section is built the same simple way ─────────────
 *
 *   QuickPicks / QuickCard   two to four big one-click picks at the top of a section, each saying "now → after"
 *   NowAfter                 the before → after of one value, the new one in blue
 *   List / ListRow           one readable single-column list: icon or picture, title, one line, now → after, action
 *   Group                    a titled block in a section (plain heading, no card), for "Your vehicles", "Skills"…
 *
 * Rules: 15px titles, 13.5px notes, one column, plenty of space, nothing smaller than 12px, no uppercase mono labels
 * inside sections, and every value shown as words a player would say ("$2,000,000", "Level 5 of 5", "Max").
 */

/** The before → after of one value: what's in the save now, muted; what it will be, in blue. Only `now` when unchanged. */
export function NowAfter({ now, after, className }: { now: ReactNode; after?: ReactNode; className?: string }) {
  return (
    <span className={cn('tabular inline-flex flex-wrap items-baseline gap-x-1.5 text-[14px]', className)}>
      <span className={cn(after != null ? 'text-muted-foreground line-through decoration-line-strong' : 'font-medium text-foreground')}>{now}</span>
      {after != null && (
        <>
          <span className="text-faint" aria-hidden="true">
            →
          </span>
          <span className="font-semibold text-select">{after}</span>
        </>
      )}
    </span>
  );
}

/** The row of big one-click picks at the top of a section. */
export function QuickPicks({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cn('grid gap-3 sm:grid-cols-2', className)}>{children}</div>;
}

/**
 * One big pick: an icon, what it does in plain words, and now → after. Pressing it toggles the pick; picked, it turns
 * blue with a check. Greyed out with `why` when it can't be picked.
 */
export function QuickCard({
  icon: Icon,
  title,
  now,
  after,
  note,
  on,
  onToggle,
  disabled,
  why,
  tag,
}: {
  icon: LucideIcon;
  title: ReactNode;
  now?: ReactNode;
  after?: ReactNode;
  note?: ReactNode;
  on: boolean;
  onToggle: () => void;
  disabled?: boolean;
  why?: ReactNode;
  tag?: ReactNode;
}) {
  const card = (
    <button
      type="button"
      aria-pressed={on}
      disabled={disabled}
      onClick={onToggle}
      className={cn(
        'group relative flex w-full items-start gap-4 rounded-2xl border p-5 text-left transition-[border-color,box-shadow,background-color,transform] duration-300 disabled:cursor-default disabled:opacity-55',
        on ? 'border-primary bg-select-soft/60 ring-4 ring-select-soft' : 'border-line bg-panel shadow-[var(--glass-shadow)] hover:-translate-y-0.5 hover:border-line-strong hover:shadow-[var(--lift-2)]',
      )}
    >
      <span className={cn('grid size-11 shrink-0 place-items-center rounded-xl border transition-colors duration-300', on ? 'border-transparent bg-primary text-primary-foreground' : 'border-line bg-subtle text-foreground')}>
        <Icon className="size-5" strokeWidth={1.75} />
      </span>
      <span className="flex min-w-0 flex-1 flex-col gap-1.5">
        <span className="flex flex-wrap items-center gap-2 text-[15px] font-semibold tracking-[-0.01em]">
          {title}
          {tag}
        </span>
        {now != null && <NowAfter now={now} after={on ? after : undefined} />}
        {note && <span className="text-[13px] leading-relaxed text-muted-foreground">{note}</span>}
        {disabled && why && <Why className="mt-0.5">{why}</Why>}
      </span>
      <span
        className={cn(
          'grid size-6 shrink-0 place-items-center rounded-full border transition-all duration-300',
          on ? 'border-transparent bg-primary text-primary-foreground' : 'border-line-strong text-transparent group-hover:border-faint',
        )}
        aria-hidden="true"
      >
        <svg viewBox="0 0 16 16" className="size-3.5" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
          <path d="M3.5 8.5l3 3 6-7" />
        </svg>
      </span>
    </button>
  );
  return card;
}

/** A titled block in a section: a plain heading with an optional count and action at the right, then its content. */
export function Group({ title, count, note, action, children, className }: { title: ReactNode; count?: ReactNode; note?: ReactNode; action?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={cn('flex min-w-0 flex-col gap-3', className)}>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="flex min-w-0 flex-col gap-0.5">
          <h3 className="flex items-center gap-2 text-[16px] font-semibold tracking-[-0.015em]">
            {title}
            {count != null && <span className="tabular rounded-full bg-tint/[0.06] px-2 py-0.5 text-[12px] font-medium text-muted-foreground">{count}</span>}
          </h3>
          {note && <p className="max-w-[64ch] text-[13.5px] leading-relaxed text-muted-foreground">{note}</p>}
        </div>
        {action}
      </div>
      {children}
    </section>
  );
}

/** One readable list: rows separated by hairlines in a single white card. */
export function List({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cn('flex flex-col overflow-hidden rounded-2xl border border-line bg-panel shadow-[var(--glass-shadow)]', className)}>{children}</div>;
}

/**
 * One row of a List: an icon (or a picture), a title, one line under it, the value now → after, and an action at the
 * right (a switch, Max, Remove…). Picked rows get a soft blue ground.
 */
export function ListRow({
  icon: Icon,
  picture,
  title,
  note,
  now,
  after,
  right,
  picked,
  tag,
  onClick,
}: {
  icon?: LucideIcon;
  picture?: string | null;
  title: ReactNode;
  note?: ReactNode;
  now?: ReactNode;
  after?: ReactNode;
  right?: ReactNode;
  picked?: boolean;
  tag?: ReactNode;
  onClick?: () => void;
}) {
  const C = onClick ? 'button' : 'div';
  return (
    <C
      {...(onClick ? { type: 'button' as const, onClick } : {})}
      className={cn(
        'flex w-full items-center gap-4 border-b border-line px-5 py-4 text-left transition-colors duration-300 last:border-b-0',
        picked ? 'bg-select-soft/50' : onClick && 'hover:bg-tint/[0.025]',
      )}
    >
      {picture ? (
        <img src={picture} alt="" draggable={false} className="h-12 w-20 shrink-0 rounded-lg border border-line object-cover" />
      ) : Icon ? (
        <span className={cn('grid size-10 shrink-0 place-items-center rounded-xl border', picked ? 'border-transparent bg-select-soft text-select' : 'border-line bg-subtle text-muted-foreground')}>
          <Icon className="size-[18px]" strokeWidth={1.75} />
        </span>
      ) : null}
      <span className="flex min-w-0 flex-1 flex-col gap-1">
        <span className="flex flex-wrap items-center gap-2 text-[15px] font-medium tracking-[-0.005em]">
          {title}
          {tag}
        </span>
        {note && <span className="text-[13px] leading-relaxed text-muted-foreground">{note}</span>}
      </span>
      {now != null && <NowAfter now={now} after={after} className="shrink-0 justify-end text-right" />}
      {right && <span className="flex shrink-0 items-center gap-2">{right}</span>}
    </C>
  );
}

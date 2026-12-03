import { FlaskConical, Info } from 'lucide-react';
import type { ReactNode } from 'react';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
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
 * While a part of the save is read: grey shapes where the content will be, so the tab keeps its size and the eye
 * knows what's coming. `grid` for picture cards (Garage), `rows` for lists of switches (the default).
 */
export function Loading({ variant = 'rows' }: { variant?: 'rows' | 'grid' }) {
  return (
    <div className="flex flex-col gap-8" role="status" aria-label="Reading this part of the save">
      <span className="sr-only">Reading this part of the save…</span>
      <div className="flex items-center justify-between gap-4">
        <div className="skel h-11 w-[220px] rounded-full" />
        <div className="skel h-10 w-[180px]" />
      </div>
      <div className="flex flex-col gap-3">
        <div className="skel h-4 w-40" />
        <div className="skel h-3 w-[min(420px,80%)] opacity-70" />
      </div>
      {variant === 'grid' ? (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          {Array.from({ length: 6 }, (_, i) => (
            <div key={i} className="flex flex-col gap-2.5 rounded-2xl border border-line p-2" style={{ opacity: 1 - i * 0.1 }}>
              <div className="skel aspect-[16/9] w-full rounded-xl" />
              <div className="skel mx-1 h-3.5 w-3/4" />
              <div className="skel mx-1 mb-1 h-3 w-1/3 opacity-70" />
            </div>
          ))}
        </div>
      ) : (
        <div className="flex flex-col">
          {Array.from({ length: 4 }, (_, i) => (
            <div key={i} className="flex items-center gap-5 border-b border-line py-4 last:border-b-0" style={{ opacity: 1 - i * 0.15 }}>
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
  );
}

/** Marks something only shown with Experimental features on: it works in the engine but hasn't been tried on a PS5. */
export function ExperimentalTag({ label = 'Experimental', className }: { label?: string; className?: string }) {
  return (
    <span
      className={cn(
        'inline-flex h-5 items-center gap-1 rounded-full border border-warn/30 bg-warn-soft px-2 text-[11px] font-medium whitespace-nowrap text-warn',
        className,
      )}
    >
      <FlaskConical className="size-3" strokeWidth={2.25} aria-hidden="true" />
      {label}
    </span>
  );
}

export function Unavailable({ why }: { why?: string | null }) {
  return (
    <div className="rounded-xl bg-subtle px-5 py-6 text-[14px] leading-relaxed text-muted-foreground">
      {why || 'This part of the save can’t be read yet. The rest of the editor still works.'}
    </div>
  );
}

export function Section({ title, note, action, children }: { title: string; note?: ReactNode; action?: ReactNode; children: ReactNode }) {
  return (
    <section className="mb-4 flex flex-col gap-3 rounded-2xl frost border border-line px-5 pt-4 pb-2 last:mb-0">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-col gap-0.5">
          <h3 className="text-[16px] font-medium">{title}</h3>
          {note && <p className="max-w-[60ch] text-[13px] leading-relaxed text-muted-foreground">{note}</p>}
        </div>
        {action}
      </div>
      {children}
    </section>
  );
}

export function WhoSwitch({ who, onWho }: { who: Who; onWho: (w: Who) => void }) {
  return (
    <div role="tablist" aria-label="Character" className="inline-flex gap-1 rounded-full bg-tint/[0.06] p-1">
      {WHO.map((w) => (
        <button
          key={w}
          role="tab"
          aria-selected={who === w}
          onClick={() => onWho(w)}
          className={cn(
            'flex h-9 items-center gap-2 rounded-full py-1 pr-4 pl-1 text-[13.5px] font-medium transition-colors',
            who === w ? 'bg-tint/[0.12] text-foreground ring-1 ring-primary/50' : 'text-muted-foreground hover:text-foreground',
          )}
        >
          <img src={`art/${w}-avatar-256.webp`} alt="" className={cn('size-7 rounded-full object-cover transition', who !== w && 'grayscale-[0.6] opacity-70')} />
          {whoName(w)}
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
            'h-8 rounded-full px-3 text-[13px] transition-colors',
            value === o.value ? 'bg-ink text-bg' : 'text-muted-foreground hover:bg-subtle hover:text-ink',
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
    <input
      type="search"
      aria-label={placeholder}
      placeholder={placeholder}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      className="h-10 w-full max-w-[320px] rounded-[10px] border border-line bg-surface px-3 text-[14px] outline-none focus:border-select"
    />
  );
}

/** Rows that can be turned on: a label, a note, a state and a switch-like button. */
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
    <div className="flex items-center gap-5 border-b border-line py-3.5 last:border-b-0">
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <span className="flex flex-wrap items-center gap-2 text-[15px] font-medium">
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
          'relative h-6 w-10 shrink-0 rounded-full transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-select disabled:opacity-40',
          on ? 'bg-primary' : 'bg-line-strong',
        )}
      >
        <span className={cn('absolute top-0.5 left-0.5 size-5 rounded-full bg-surface shadow-sm transition-transform', on && 'translate-x-4')} />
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

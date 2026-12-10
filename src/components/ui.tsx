/**
 * The app's building blocks in Calm, its design system (index.css): the same small API every screen uses. The one thing
 * to do next is a dark ink pill; the rest are white pills with a hairline, or quiet text. Panels are white cards with a
 * hairline border. Status chips pair a soft colour with words.
 */
import { Check } from 'lucide-react';
import { motion } from 'motion/react';
import { forwardRef, type ButtonHTMLAttributes, type ReactNode } from 'react';
import { Checkbox as UiCheckbox } from '@/components/ui/checkbox';
import { Switch as UiSwitch } from '@/components/ui/switch';
import { cn } from '../lib/cn';

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: 'primary' | 'secondary' | 'ghost';
  size?: 'sm' | 'md' | 'lg';
};

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { className, variant = 'primary', size = 'md', type = 'button', ...props },
  ref,
) {
  return (
    <button
      ref={ref}
      type={type}
      className={cn(
        'relative inline-flex shrink-0 items-center justify-center gap-2 whitespace-nowrap outline-none select-none',
        'transition-[background-color,box-shadow,transform,opacity,color,border-color] duration-200 ease-[cubic-bezier(.2,.7,.2,1)]',
        'focus-visible:ring-[3px] focus-visible:ring-ring/45 active:translate-y-px disabled:pointer-events-none',
        '[&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*=size-])]:size-4',
        size === 'lg' && 'h-11 rounded-full px-6 text-[14.5px]',
        size === 'md' && 'h-10 rounded-full px-5 text-[14px]',
        size === 'sm' && 'h-8 rounded-full px-3.5 text-[13px]',
        variant === 'primary' && 'bg-ink-button font-medium text-ink-button-fg hover:opacity-90 disabled:opacity-30',
        variant === 'secondary' && 'border border-line-strong bg-panel font-medium text-foreground shadow-[0_1px_2px_rgb(16_24_40/0.05)] hover:bg-subtle disabled:opacity-40',
        variant === 'ghost' && 'font-medium text-muted-foreground hover:bg-tint/[0.06] hover:text-foreground disabled:opacity-40',
        className,
      )}
      {...props}
    />
  );
});

/** The app's signature loading ring (glossy violet→magenta). `className` sets its size (e.g. `size-4`) and spacing. */
export function Spinner({ className }: { className?: string }) {
  return <span className={cn('sg-loader size-5', className)} aria-hidden="true" />;
}

export type Tone = 'neutral' | 'ok' | 'warn' | 'select' | 'bad' | 'sun';

/** A status pill: a dot and words. */
export function Tag({ tone = 'neutral', children, dot = tone !== 'neutral' && tone !== 'select' }: { tone?: Tone; children: ReactNode; dot?: boolean }) {
  return (
    <span
      className={cn(
        'inline-flex h-6 shrink-0 items-center gap-1.5 rounded-md px-2 text-[12px] font-medium whitespace-nowrap',
        tone === 'neutral' && 'bg-tint/[0.06] text-muted-foreground',
        tone === 'ok' && 'bg-ok-soft text-ok',
        tone === 'warn' && 'bg-warn-soft text-warn',
        tone === 'bad' && 'bg-bad-soft text-bad',
        tone === 'sun' && 'bg-sun-soft text-sun',
        tone === 'select' && 'bg-select-soft text-select',
      )}
    >
      {dot && <span className="size-1.5 rounded-full bg-current" />}
      {children}
    </span>
  );
}

/** A white card with a hairline border. */
export function Panel({ className, children, ...rest }: { className?: string; children: ReactNode } & React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div className={cn('rounded-2xl border border-line bg-panel shadow-[var(--glass-shadow)]', className)} {...rest}>
      {children}
    </div>
  );
}

export function Checkbox({ id, checked, onChange }: { id: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <UiCheckbox
      id={id}
      checked={checked}
      onCheckedChange={(v) => onChange(v === true)}
      className="size-[18px] rounded-[5px] border border-line-strong transition-colors data-[state=checked]:border-primary data-[state=checked]:bg-primary data-[state=checked]:text-primary-foreground"
    />
  );
}

export function Switch({ id, checked, onChange }: { id: string; checked: boolean; onChange: (v: boolean) => void }) {
  return <UiSwitch id={id} checked={checked} onCheckedChange={onChange} className="data-[state=checked]:bg-primary" />;
}

/** A check that pops in. */
export function DoneMark({ size = 20 }: { size?: number }) {
  return (
    <motion.span
      initial={{ scale: 0.6, opacity: 0 }}
      animate={{ scale: 1, opacity: 1 }}
      transition={{ type: 'spring', stiffness: 420, damping: 22 }}
      className="grid shrink-0 place-items-center rounded-full bg-ok text-background"
      style={{ width: size, height: size }}
    >
      <motion.span
        className="grid place-items-center"
        initial={{ scale: 0.4, opacity: 0, rotate: -20 }}
        animate={{ scale: 1, opacity: 1, rotate: 0 }}
        transition={{ type: 'spring', stiffness: 520, damping: 20, delay: 0.06 }}
      >
        <Check style={{ width: size * 0.62, height: size * 0.62 }} strokeWidth={3.2} aria-hidden="true" />
      </motion.span>
    </motion.span>
  );
}

export function StatusLine({ state, children }: { state: 'working' | 'done' | 'idle'; children: ReactNode }) {
  return (
    <div className="flex items-center gap-3" aria-live="polite">
      {state === 'working' && <Spinner className="text-primary" />}
      {state === 'done' && <DoneMark />}
      {state === 'idle' && <span className="size-5 rounded-full border border-line-strong" />}
      <span className={cn('text-[15px]', state === 'done' ? 'text-foreground' : 'text-muted-foreground')}>{children}</span>
    </div>
  );
}

export function Kbd({ children }: { children: ReactNode }) {
  return (
    <span className="inline-flex h-7 items-center rounded-md border border-line-strong border-b-2 bg-panel px-2.5 font-mono text-[12.5px] font-medium whitespace-nowrap">
      {children}
    </span>
  );
}

export { Check };

/** A square, soft-grey well with an icon in it: the leading mark of a list row or card (as in a job list). */
export function IconWell({ children, tone = 'neutral', className }: { children: ReactNode; tone?: 'neutral' | 'select' | 'ok' | 'warn' | 'bad'; className?: string }) {
  return (
    <span
      className={cn(
        'grid size-9 shrink-0 place-items-center rounded-[10px] border [&_svg]:size-[18px]',
        tone === 'neutral' && 'border-line bg-subtle text-muted-foreground',
        tone === 'select' && 'border-transparent bg-select-soft text-select',
        tone === 'ok' && 'border-transparent bg-ok-soft text-ok',
        tone === 'warn' && 'border-transparent bg-warn-soft text-warn',
        tone === 'bad' && 'border-transparent bg-bad-soft text-bad',
        className,
      )}
    >
      {children}
    </span>
  );
}

/** A thin progress bar: blue while moving, green when done. value 0..1, or null for "working" (moving light). */
export function Bar({ value, done, className }: { value: number | null; done?: boolean; className?: string }) {
  return (
    <span className={cn('relative block h-1.5 w-full overflow-hidden rounded-full bg-tint/[0.07]', className)}>
      <span
        className={cn('absolute inset-y-0 left-0 rounded-full transition-[width] duration-500', done ? 'bg-ok' : 'bg-primary', value == null && 'bar-flow w-1/3 animate-pulse')}
        style={value == null ? undefined : { width: `${Math.max(4, Math.min(100, value * 100))}%` }}
      />
    </span>
  );
}

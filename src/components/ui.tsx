import * as CheckboxPrimitive from '@radix-ui/react-checkbox';
import * as SwitchPrimitive from '@radix-ui/react-switch';
import { Check } from 'lucide-react';
import type { ButtonHTMLAttributes, ReactNode } from 'react';
import { cn } from '../lib/cn';

const focus = 'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-select';

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: 'primary' | 'secondary' | 'ghost';
  size?: 'sm' | 'md' | 'lg';
};

export function Button({ className, variant = 'primary', size = 'md', type = 'button', ...props }: ButtonProps) {
  return (
    <button
      type={type}
      className={cn(
        'inline-flex shrink-0 items-center justify-center gap-2 rounded-[10px] font-medium whitespace-nowrap transition-[opacity,background-color,border-color,color] disabled:cursor-not-allowed',
        focus,
        size === 'lg' && 'h-12 px-6 text-[15px]',
        size === 'md' && 'h-11 px-5 text-[14px]',
        size === 'sm' && 'h-9 px-3 text-[13px]',
        variant === 'primary' && 'bg-primary text-on-primary hover:opacity-90 disabled:opacity-30',
        variant === 'secondary' &&
          'border border-line bg-surface text-ink hover:border-line-strong disabled:opacity-50',
        variant === 'ghost' && 'text-muted hover:bg-subtle hover:text-ink disabled:opacity-40',
        className,
      )}
      {...props}
    />
  );
}

export function Spinner({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={cn('size-5 animate-spin', className)} aria-hidden="true">
      <circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" strokeOpacity="0.18" strokeWidth="2.5" />
      <path d="M12 3a9 9 0 0 1 9 9" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" />
    </svg>
  );
}

export function Tag({ tone = 'neutral', children }: { tone?: 'neutral' | 'ok' | 'warn' | 'select'; children: ReactNode }) {
  return (
    <span
      className={cn(
        'inline-flex h-6 items-center gap-1.5 rounded-full px-2.5 text-[12px] font-medium whitespace-nowrap',
        tone === 'neutral' && 'bg-subtle text-muted',
        tone === 'ok' && 'bg-ok-soft text-ok',
        tone === 'warn' && 'bg-warn-soft text-warn',
        tone === 'select' && 'bg-select-soft text-select',
      )}
    >
      {children}
    </span>
  );
}

export function Panel({ className, children }: { className?: string; children: ReactNode }) {
  return <div className={cn('rounded-2xl border border-line bg-surface', className)}>{children}</div>;
}

export function Checkbox({ id, checked, onChange }: { id: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <CheckboxPrimitive.Root
      id={id}
      checked={checked}
      onCheckedChange={(v) => onChange(v === true)}
      className={cn(
        'grid size-5 shrink-0 place-items-center rounded-[6px] border border-line-strong bg-surface transition-colors data-[state=checked]:border-primary data-[state=checked]:bg-primary',
        focus,
      )}
    >
      <CheckboxPrimitive.Indicator>
        <Check className="size-3.5 text-on-primary" strokeWidth={3} />
      </CheckboxPrimitive.Indicator>
    </CheckboxPrimitive.Root>
  );
}

export function Switch({ id, checked, onChange }: { id: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <SwitchPrimitive.Root
      id={id}
      checked={checked}
      onCheckedChange={onChange}
      className={cn(
        'relative h-6 w-10 shrink-0 rounded-full bg-line-strong transition-colors data-[state=checked]:bg-primary',
        focus,
      )}
    >
      <SwitchPrimitive.Thumb className="block size-5 translate-x-0.5 rounded-full bg-surface shadow-sm transition-transform data-[state=checked]:translate-x-[18px]" />
    </SwitchPrimitive.Root>
  );
}

export function StatusLine({ state, children }: { state: 'working' | 'done' | 'idle'; children: ReactNode }) {
  return (
    <div className="flex items-center gap-3" aria-live="polite">
      {state === 'working' && <Spinner className="text-muted" />}
      {state === 'done' && (
        <span className="grid size-5 place-items-center rounded-full bg-ok text-surface">
          <Check className="size-3.5" strokeWidth={3} />
        </span>
      )}
      {state === 'idle' && <span className="size-5 rounded-full border border-line-strong" />}
      <span className={cn('text-[15px]', state === 'done' ? 'text-ink' : 'text-muted')}>{children}</span>
    </div>
  );
}

export function Kbd({ children }: { children: ReactNode }) {
  return (
    <span className="inline-flex h-8 items-center rounded-lg border border-line bg-surface px-3 text-[14px] whitespace-nowrap">
      {children}
    </span>
  );
}

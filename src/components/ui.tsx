/**
 * The app's building blocks in Leonida, its own design system (index.css): the same small API every screen uses.
 * Buttons are wide Archivo on Vice pink, panels are flat surfaces with soft depth, status always pairs colour with
 * words. Motion gives the state changes a little life.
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
        size === 'lg' && 'h-[52px] rounded-2xl px-6 text-[15px]',
        size === 'md' && 'h-11 rounded-[14px] px-5 text-[14px]',
        size === 'sm' && 'h-9 rounded-xl px-3.5 text-[13px]',
        variant === 'primary' &&
          'bg-primary font-heading font-bold text-primary-foreground [font-stretch:112%] shadow-[0_10px_28px_-12px_var(--glow)] hover:-translate-y-px hover:shadow-[0_14px_34px_-12px_var(--glow)] hover:brightness-[1.06] disabled:opacity-35 disabled:shadow-none',
        variant === 'secondary' && 'border border-line-strong bg-transparent font-semibold text-foreground hover:border-tint/30 hover:bg-tint/[0.05] disabled:opacity-40',
        variant === 'ghost' && 'font-medium text-muted-foreground hover:bg-tint/[0.07] hover:text-foreground disabled:opacity-40',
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
        'inline-flex h-7 shrink-0 items-center gap-2 rounded-full px-3 text-[12px] font-semibold whitespace-nowrap',
        tone === 'neutral' && 'bg-tint/[0.07] text-muted-foreground',
        tone === 'ok' && 'bg-ok-soft text-ok',
        tone === 'warn' && 'bg-warn-soft text-warn',
        tone === 'bad' && 'bg-bad-soft text-bad',
        tone === 'sun' && 'bg-sun-soft text-sun',
        tone === 'select' && 'bg-select-soft text-select',
      )}
    >
      {dot && <span className="size-[7px] rounded-full bg-current" />}
      {children}
    </span>
  );
}

/** A frosted panel over the scene. */
export function Panel({ className, children, ...rest }: { className?: string; children: ReactNode } & React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div className={cn('glass rounded-[22px]', className)} {...rest}>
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
      className="size-5 rounded-[7px] border-[1.5px] border-line-strong transition-colors data-[state=checked]:border-primary data-[state=checked]:bg-primary data-[state=checked]:text-primary-foreground"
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
    <span className="inline-flex h-8 items-center rounded-[10px] border border-line-strong border-b-[3px] bg-tint/[0.04] px-3 text-[13.5px] font-semibold whitespace-nowrap">
      {children}
    </span>
  );
}

export { Check };

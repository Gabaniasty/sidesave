/**
 * The app's building blocks, on top of shadcn/ui (src/components/ui/*): the same small API the screens use,
 * with the new look. Motion gives the state changes a little life.
 */
import { Check } from 'lucide-react';
import { motion } from 'motion/react';
import type { ButtonHTMLAttributes, ReactNode } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button as UiButton } from '@/components/ui/button';
import { Checkbox as UiCheckbox } from '@/components/ui/checkbox';
import { Switch as UiSwitch } from '@/components/ui/switch';
import { cn } from '../lib/cn';

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: 'primary' | 'secondary' | 'ghost';
  size?: 'sm' | 'md' | 'lg';
};

export function Button({ className, variant = 'primary', size = 'md', type = 'button', ...props }: ButtonProps) {
  return (
    <UiButton
      type={type}
      variant={variant === 'primary' ? 'default' : variant === 'secondary' ? 'outline' : 'ghost'}
      className={cn(
        'gap-2 rounded-xl font-medium transition-[background-color,box-shadow,transform,opacity] [&_svg:not([class*=size-])]:size-4',
        size === 'lg' && 'h-12 px-6 text-[15px]',
        size === 'md' && 'h-11 px-5 text-[14px]',
        size === 'sm' && 'h-9 px-3.5 text-[13px]',
        variant === 'primary' &&
          'bg-primary text-primary-foreground shadow-[0_8px_28px_-10px_rgb(255_122_77/0.8)] hover:bg-primary/90 hover:shadow-[0_10px_34px_-10px_rgb(255_122_77/0.95)] disabled:opacity-35 disabled:shadow-none',
        variant === 'secondary' && 'border-line-strong bg-white/[0.04] text-foreground backdrop-blur hover:bg-white/[0.09]',
        variant === 'ghost' && 'text-muted-foreground hover:bg-white/[0.07] hover:text-foreground',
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
    <Badge
      variant="outline"
      className={cn(
        'h-6 rounded-full border-transparent px-2.5 text-[12px] font-medium whitespace-nowrap',
        tone === 'neutral' && 'bg-white/[0.07] text-muted-foreground',
        tone === 'ok' && 'bg-ok-soft text-ok',
        tone === 'warn' && 'bg-warn-soft text-warn',
        tone === 'select' && 'bg-select-soft text-select',
      )}
    >
      {children}
    </Badge>
  );
}

/** A frosted panel over the scene. */
export function Panel({ className, children, ...rest }: { className?: string; children: ReactNode } & React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div className={cn('glass rounded-2xl', className)} {...rest}>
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
      className="size-5 rounded-md border-line-strong data-[state=checked]:border-primary data-[state=checked]:bg-primary data-[state=checked]:text-primary-foreground"
    />
  );
}

export function Switch({ id, checked, onChange }: { id: string; checked: boolean; onChange: (v: boolean) => void }) {
  return <UiSwitch id={id} checked={checked} onCheckedChange={onChange} className="data-[state=checked]:bg-primary" />;
}

/** A check that draws itself in. */
export function DoneMark({ size = 20 }: { size?: number }) {
  return (
    <motion.span
      initial={{ scale: 0.6, opacity: 0 }}
      animate={{ scale: 1, opacity: 1 }}
      transition={{ type: 'spring', stiffness: 420, damping: 22 }}
      className="grid shrink-0 place-items-center rounded-full bg-ok text-[#06140c]"
      style={{ width: size, height: size }}
    >
      <svg viewBox="0 0 24 24" width={size * 0.62} height={size * 0.62} aria-hidden="true">
        <motion.path
          d="M5 12.5l4.5 4.5L19 7.5"
          fill="none"
          stroke="currentColor"
          strokeWidth={3.2}
          strokeLinecap="round"
          strokeLinejoin="round"
          initial={{ pathLength: 0 }}
          animate={{ pathLength: 1 }}
          transition={{ duration: 0.35, delay: 0.08 }}
        />
      </svg>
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
    <span className="inline-flex h-8 items-center rounded-lg border border-line bg-white/[0.05] px-3 text-[14px] whitespace-nowrap">
      {children}
    </span>
  );
}

export { Check };

import { AlertTriangle, Check, House, LifeBuoy, ShieldCheck, type LucideIcon } from 'lucide-react';
import { motion } from 'motion/react';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { cn } from '../lib/cn';
import { Ring } from '../kit/Loader';

export type RailItem = {
  id: string;
  label: string;
  icon: LucideIcon;
  detail?: string;
  state?: 'done' | 'busy' | 'failed' | null;
  disabled?: boolean;
};

/**
 * The thin icon rail on the left (0.5.0): Home, then the eight steps, then My saves and Help at the bottom. Each icon
 * says what it is on hover; the one you're on sits in a soft blue square that slides between them.
 */
export function Rail({
  items,
  active,
  onPick,
  onHome,
  onSaves,
  onHelp,
  home,
  saves,
}: {
  items: RailItem[];
  active: string | null;
  onPick: (id: string) => void;
  onHome: () => void;
  onSaves: () => void;
  onHelp: () => void;
  home: boolean;
  saves: boolean;
}) {
  return (
    <nav className="flex w-[60px] shrink-0 flex-col items-center gap-1 border-r border-line py-3" aria-label="Steps">
      <RailButton label="Home" icon={House} on={home} onClick={onHome} />
      <span className="my-1.5 h-px w-6 bg-line" />
      {items.map((it) => (
        <RailButton
          key={it.id}
          label={it.label}
          detail={it.detail}
          icon={it.icon}
          on={it.id === active}
          state={it.state}
          disabled={it.disabled}
          onClick={() => !it.disabled && onPick(it.id)}
        />
      ))}
      <span className="flex-1" />
      <RailButton label="My saves" detail="Where your saves are, and the way back" icon={ShieldCheck} on={saves} onClick={onSaves} />
      <RailButton label="Help" detail="Connection check, logs, support" icon={LifeBuoy} on={false} onClick={onHelp} />
    </nav>
  );
}

function RailButton({
  label,
  detail,
  icon: Icon,
  on,
  state,
  disabled,
  onClick,
}: {
  label: string;
  detail?: string;
  icon: LucideIcon;
  on: boolean;
  state?: RailItem['state'];
  disabled?: boolean;
  onClick: () => void;
}) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <button
          type="button"
          onClick={onClick}
          aria-label={label}
          aria-current={on ? 'page' : undefined}
          aria-disabled={disabled}
          className={cn(
            'relative grid size-10 place-items-center rounded-xl outline-none transition-colors duration-200 focus-visible:ring-2 focus-visible:ring-ring',
            on ? 'text-select' : disabled ? 'cursor-default text-faint/60' : 'text-muted-foreground hover:bg-tint/[0.05] hover:text-foreground',
          )}
        >
          {on && <motion.span layoutId="rail-on" className="absolute inset-0 rounded-xl bg-select-soft" transition={{ type: 'spring', stiffness: 500, damping: 38 }} />}
          {state === 'busy' ? <Ring className="relative size-[18px]" /> : <Icon className="relative size-[19px]" strokeWidth={1.75} />}
          {state === 'done' && !on && (
            <span className="absolute right-1 bottom-1 grid size-3.5 place-items-center rounded-full bg-ok text-on-status ring-2 ring-[var(--panel)]">
              <Check className="size-2" strokeWidth={4} />
            </span>
          )}
          {state === 'failed' && (
            <span className="absolute right-0.5 bottom-0.5 grid size-3.5 place-items-center rounded-full bg-bad text-on-status ring-2 ring-[var(--panel)]">
              <AlertTriangle className="size-2" strokeWidth={3} />
            </span>
          )}
        </button>
      </TooltipTrigger>
      <TooltipContent side="right" sideOffset={10} className="max-w-[240px]">
        <div className="flex flex-col gap-0.5 py-0.5">
          <span className="font-medium">{label}</span>
          {detail && <span className="opacity-75">{detail}</span>}
        </div>
      </TooltipContent>
    </Tooltip>
  );
}

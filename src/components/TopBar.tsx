import { AlertTriangle, Check, Gamepad2, History, ScrollText, Terminal, Volume2, VolumeX } from 'lucide-react';
import { motion } from 'motion/react';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { cn } from '../lib/cn';
import { useEngine } from '../lib/engine';
import { onOpenLogs } from '../lib/logsPanel';
import { isDemo } from '../lib/sg';
import type { NavItem } from './AppSidebar';
import { Credits } from './Credits';
import { LogConsole } from './LogConsole';
import { AUTHOR, Wordmark } from './layout';
import { useMusic } from './MusicPlayer';
import { UpdateButton } from './UpdateButton';
import { WindowControls } from './WindowControls';
import { Changelog } from './WhatsNew';

/**
 * The launcher's top bar (replaces the old left sidebar + title bar): the logo, a horizontal rail of the steps you
 * move through (or the editor's sections while editing), and on the right the PS5 status, a few tools (changelog,
 * credits, logs, music, updates) and whatever the screen puts there. It's the window's drag handle too.
 */
export function TopBar({
  items,
  active,
  onPick,
  editing,
  right,
}: {
  items: NavItem[];
  active: string | null;
  onPick: (id: string) => void;
  editing: boolean;
  right?: ReactNode;
}) {
  const { state, offline } = useEngine();
  const music = useMusic();
  const [credits, setCredits] = useState(false);
  const [log, setLog] = useState(false);
  const [logs, setLogs] = useState(false);
  useEffect(() => onOpenLogs(() => setLogs(true)), []);
  const ps5 = state?.console;
  const live = !!ps5 && !offline;
  const railRef = useRef<HTMLDivElement>(null);

  // Keep the active item scrolled into view on the horizontal rail.
  useEffect(() => {
    const el = railRef.current?.querySelector('[data-active="true"]') as HTMLElement | null;
    el?.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
  }, [active]);

  return (
    <div className="drag relative flex h-[60px] shrink-0 items-center gap-3 border-b border-white/[0.06] px-4 sm:px-5">
      <Credits open={credits} onClose={() => setCredits(false)} />
      <Changelog open={log} onClose={() => setLog(false)} />
      <LogConsole open={logs} onClose={() => setLogs(false)} />

      {/* Logo */}
      <div className="flex shrink-0 items-center gap-2.5">
        <span className="grid size-8 place-items-center rounded-[10px] bg-[linear-gradient(135deg,var(--loader-a),var(--loader-b))] shadow-[0_6px_16px_-6px_var(--loader-glow)]">
          <Gamepad2 className="size-[18px] text-white" strokeWidth={2} />
        </span>
        <span className="hidden flex-col leading-none sm:flex">
          <Wordmark className="text-[14.5px]" />
          <span className="mt-0.5 text-[10px] text-muted-foreground">
            by {AUTHOR}
            {isDemo() && <span className="ml-1 rounded border border-dashed border-line-strong px-1 font-mono text-[9px]">demo</span>}
          </span>
        </span>
      </div>

      {/* The rail of steps / editor sections. */}
      <nav ref={railRef} className="no-drag flex min-w-0 flex-1 items-center gap-1 overflow-x-auto px-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden" aria-label={editing ? 'Editor sections' : 'Steps'}>
        {items.map((it) => {
          const on = it.id === active;
          const Icon = it.icon;
          return (
            <button
              key={it.id}
              type="button"
              data-active={on}
              onClick={() => !it.disabled && !on && onPick(it.id)}
              aria-current={on ? 'page' : undefined}
              aria-disabled={it.disabled}
              title={it.hint ?? it.label}
              className={cn(
                'relative flex h-9 shrink-0 items-center gap-2 rounded-full px-3 text-[13px] whitespace-nowrap transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring',
                on ? 'text-foreground' : it.disabled ? 'cursor-default text-muted-foreground/40' : 'text-muted-foreground hover:bg-white/[0.05] hover:text-foreground',
              )}
            >
              {on && <motion.span layoutId="rail-pill" className="absolute inset-0 rounded-full bg-white/[0.08] ring-1 ring-[color:var(--loader-a)]/40" transition={{ type: 'spring', stiffness: 500, damping: 40 }} />}
              <Icon className={cn('relative size-[15px] shrink-0', on && 'text-[color:var(--loader-a)]')} strokeWidth={2} />
              {/* On narrow windows only the current step keeps its label; the rest are icons, so the rail never crowds. */}
              <span className={cn('relative', on ? 'inline' : 'hidden xl:inline')}>{it.label}</span>
              <Mark item={it} />
            </button>
          );
        })}
      </nav>

      {/* Right: screen extra, PS5 status, tools. */}
      <div className="no-drag flex shrink-0 items-center gap-2">
        {right}
        <Tip label={offline ? 'Engine not running' : ps5 ? `${ps5.name || 'PS5'} · ${ps5.host}` : 'No PS5 connected'}>
          <span className="flex items-center gap-2 rounded-full border border-white/10 bg-white/[0.04] py-1.5 pr-3 pl-1.5">
            <span className="relative grid size-6 place-items-center rounded-full bg-white/[0.06]">
              <Gamepad2 className={cn('size-3.5', live ? 'text-ok' : 'text-muted-foreground')} strokeWidth={2} />
              <span className={cn('absolute -right-0.5 -bottom-0.5 size-[7px] rounded-full ring-2 ring-[#101014]', offline ? 'bg-bad' : live ? 'bg-ok' : 'bg-line-strong')} />
            </span>
            <span className="hidden text-[12px] text-muted-foreground lg:inline">{offline ? 'Engine off' : ps5 ? ps5.name || 'PS5' : 'No PS5'}</span>
          </span>
        </Tip>
        <div className="flex items-center gap-0.5">
          {/* Changelog and Credits are reference reading, so they fold away on narrow windows; Logs and music stay. */}
          <IconBtn label="Changelog" className="hidden lg:grid" onClick={() => setLog(true)}><History className="size-[16px]" strokeWidth={1.75} /></IconBtn>
          <IconBtn label="Credits" className="hidden lg:grid" onClick={() => setCredits(true)}><ScrollText className="size-[16px]" strokeWidth={1.75} /></IconBtn>
          <IconBtn label="Logs" onClick={() => setLogs(true)}><Terminal className="size-[16px]" strokeWidth={1.75} /></IconBtn>
          {music && (
            <IconBtn label={music.on ? 'Turn music off' : 'Turn music on'} onClick={music.toggle}>
              {music.on ? <Volume2 className="size-[16px]" strokeWidth={1.75} /> : <VolumeX className="size-[16px]" strokeWidth={1.75} />}
            </IconBtn>
          )}
        </div>
        <span className="text-[11.5px]">
          <UpdateButton />
        </span>
        <WindowControls className="ml-0.5" />
      </div>
    </div>
  );
}

/** A step's state, or a section's count of picked changes, at the right of a rail item. */
function Mark({ item }: { item: NavItem }) {
  if (item.state === 'failed') return <AlertTriangle className="relative size-3.5 text-bad" />;
  if (item.state === 'busy') return <span className="sg-loader relative size-3.5" aria-hidden="true" />;
  if (item.state === 'done')
    return (
      <span className="relative grid size-4 place-items-center rounded-full bg-ok-soft text-ok">
        <Check className="size-2.5" strokeWidth={3} />
      </span>
    );
  if (item.count)
    return <span className="tabular relative grid h-4 min-w-4 place-items-center rounded-full bg-[color:var(--loader-a)] px-1 text-[10px] font-semibold text-white">{item.count}</span>;
  return null;
}

function Tip({ label, children }: { label: ReactNode; children: ReactNode }) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>{children}</TooltipTrigger>
      <TooltipContent side="bottom" sideOffset={8}>
        {label}
      </TooltipContent>
    </Tooltip>
  );
}

function IconBtn({ label, onClick, children, className }: { label: string; onClick: () => void; children: ReactNode; className?: string }) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <button
          type="button"
          onClick={onClick}
          aria-label={label}
          className={cn('grid size-8 place-items-center rounded-lg text-muted-foreground transition-colors hover:bg-white/[0.07] hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none', className)}
        >
          {children}
        </button>
      </TooltipTrigger>
      <TooltipContent side="bottom" sideOffset={6}>
        {label}
      </TooltipContent>
    </Tooltip>
  );
}

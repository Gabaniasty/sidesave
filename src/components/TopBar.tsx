import { AlertTriangle, Check, Gamepad2, History, LifeBuoy, Moon, ScrollText, Sun, Terminal, Volume2, VolumeX } from 'lucide-react';
import { motion } from 'motion/react';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { cn } from '../lib/cn';
import { useEngine } from '../lib/engine';
import { onOpenLogs } from '../lib/logsPanel';
import { isDemo } from '../lib/sg';
import { useTheme } from '../lib/theme';
import { HelpCenter, onOpenHelp } from './HelpCenter';
import type { NavItem } from './AppSidebar';
import { Credits } from './Credits';
import { GarlicPill } from './GarlicStatus';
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
  const [help, setHelp] = useState(false);
  const { theme, toggle } = useTheme();
  useEffect(() => onOpenLogs(() => setLogs(true)), []);
  useEffect(() => onOpenHelp(() => setHelp(true)), []);
  const ps5 = state?.console;
  const live = !!ps5 && !offline;
  const railRef = useRef<HTMLDivElement>(null);

  // Keep the active item scrolled into view on the horizontal rail.
  useEffect(() => {
    const el = railRef.current?.querySelector('[data-active="true"]') as HTMLElement | null;
    el?.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
  }, [active]);

  return (
    <>
    {/* The panels it opens live outside the bar, so they're never part of the window's drag region. */}
    <HelpCenter open={help} onClose={() => setHelp(false)} onLogs={() => setLogs(true)} />
    <Credits open={credits} onClose={() => setCredits(false)} />
    <Changelog open={log} onClose={() => setLog(false)} />
    <LogConsole open={logs} onClose={() => setLogs(false)} />
    <div className="drag relative flex h-[64px] shrink-0 items-center gap-3 border-b border-line px-4 sm:px-5">

      {/* Logo */}
      <div className="flex shrink-0 items-center gap-2.5">
        <span className="hidden flex-col leading-none sm:flex">
          <Wordmark className="text-[15px]" />
          <span className="mt-1 text-[10.5px] text-muted-foreground">
            by {AUTHOR}
            {isDemo() && <span className="ml-1 rounded border border-dashed border-line-strong px-1 font-mono text-[9px]">demo</span>}
          </span>
        </span>
      </div>

      {/* The rail: the steps drawn as a GPS route, or the editor's sections as tabs. */}
      <nav ref={railRef} className="no-drag flex min-w-0 flex-1 items-center gap-0.5 overflow-x-auto px-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden" aria-label={editing ? 'Editor sections' : 'Steps'}>
        {items.map((it, i) => {
          const on = it.id === active;
          const Icon = it.icon;
          const last = i === items.length - 1;
          if (!editing)
            return (
              <div key={it.id} className="flex shrink-0 items-center">
                <button
                  type="button"
                  data-active={on}
                  onClick={() => !it.disabled && !on && onPick(it.id)}
                  aria-current={on ? 'step' : undefined}
                  aria-disabled={it.disabled}
                  title={it.hint ?? it.label}
                  className={cn(
                    'relative flex h-9 items-center gap-2 rounded-full px-2.5 text-[13px] whitespace-nowrap transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring',
                    on ? 'font-semibold text-foreground' : it.disabled ? 'cursor-default text-muted-foreground/45' : 'text-muted-foreground hover:text-foreground',
                  )}
                >
                  <Stop item={it} on={on} />
                  <span className={cn(on ? 'inline' : 'hidden 2xl:inline')}>{it.label}</span>
                </button>
                {!last && <span aria-hidden="true" className={cn('h-[3px] w-3 rounded-full lg:w-5', it.state === 'done' ? 'bg-ok/70' : 'bg-tint/[0.12]')} />}
              </div>
            );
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
                on ? 'font-semibold text-primary-foreground' : it.disabled ? 'cursor-default text-muted-foreground/40' : 'text-muted-foreground hover:bg-tint/[0.06] hover:text-foreground',
              )}
            >
              {on && <motion.span layoutId="rail-pill" className="absolute inset-0 rounded-full bg-primary shadow-[0_8px_20px_-10px_var(--glow)]" transition={{ type: 'spring', stiffness: 500, damping: 40 }} />}
              <Icon className="relative size-[15px] shrink-0" strokeWidth={2} />
              <span className={cn('relative', on ? 'inline' : 'hidden min-[1500px]:inline')}>{it.label}</span>
              <Mark item={it} on={on} />
            </button>
          );
        })}
      </nav>

      {/* Right: screen extra, PS5 status, tools. */}
      <div className="no-drag flex shrink-0 items-center gap-2">
        {right}
        <GarlicPill />
        <Tip label={offline ? 'Engine not running' : ps5 ? `${ps5.name || 'PS5'} · ${ps5.host}` : 'No PS5 connected'}>
          <span className="flex items-center gap-2 rounded-full bg-tint/[0.06] py-1.5 pr-3 pl-1.5">
            <span className="relative grid size-6 place-items-center rounded-full bg-tint/[0.07]">
              <Gamepad2 className={cn('size-3.5', live ? 'text-ok' : 'text-muted-foreground')} strokeWidth={2} />
              <span className={cn('absolute -right-0.5 -bottom-0.5 size-[7px] rounded-full ring-2 ring-[var(--panel)]', offline ? 'bg-bad' : live ? 'bg-ok' : 'bg-line-strong')} />
            </span>
            <span className="hidden text-[12px] text-muted-foreground lg:inline">{offline ? 'Engine off' : ps5 ? ps5.name || 'PS5' : 'No PS5'}</span>
          </span>
        </Tip>
        <div className="flex items-center gap-0.5">
          {/* Changelog and Credits are reference reading, so they fold away on narrow windows; Logs and music stay. */}
          <IconBtn label="Changelog" className="hidden lg:grid" onClick={() => setLog(true)}><History className="size-[16px]" strokeWidth={1.75} /></IconBtn>
          <IconBtn label="Credits" className="hidden lg:grid" onClick={() => setCredits(true)}><ScrollText className="size-[16px]" strokeWidth={1.75} /></IconBtn>
          <IconBtn label="Help & connection check" onClick={() => setHelp(true)}><LifeBuoy className="size-[16px]" strokeWidth={1.75} /></IconBtn>
          <IconBtn label="Logs" className="hidden md:grid" onClick={() => setLogs(true)}><Terminal className="size-[16px]" strokeWidth={1.75} /></IconBtn>
          <IconBtn label={theme === 'dark' ? 'Day theme' : 'Night theme'} onClick={toggle}>
            {theme === 'dark' ? <Sun className="size-[16px]" strokeWidth={1.75} /> : <Moon className="size-[16px]" strokeWidth={1.75} />}
          </IconBtn>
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
    </>
  );
}

/** A route stop: mint when done, pink with a halo for where you are, a warning when it stopped, hollow ahead. */
function Stop({ item, on }: { item: NavItem; on: boolean }) {
  if (item.state === 'failed') return <AlertTriangle className="size-3.5 text-bad" />;
  if (item.state === 'busy') return <span className="sg-loader size-3.5" aria-hidden="true" />;
  if (item.state === 'done' && !on)
    return (
      <span className="grid size-4 place-items-center rounded-full bg-ok text-background">
        <Check className="size-2.5" strokeWidth={3.5} />
      </span>
    );
  if (on) return <span className="size-3 rounded-full bg-primary shadow-[0_0_0_4px_var(--select-soft)]" />;
  return <span className="size-2.5 rounded-full border-2 border-line-strong" />;
}

/** An editor section's count of picked changes. */
function Mark({ item, on }: { item: NavItem; on: boolean }) {
  if (item.count)
    return <span className={cn('tabular relative grid h-4 min-w-4 place-items-center rounded-full px-1 text-[10px] font-bold', on ? 'bg-primary-foreground text-primary' : 'bg-primary text-primary-foreground')}>{item.count}</span>;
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
          className={cn('grid size-8 place-items-center rounded-lg text-muted-foreground transition-colors hover:bg-tint/[0.07] hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none', className)}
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

import { AlertTriangle, Check, Gamepad2, History, Moon, ScrollText, Sun, Terminal, Volume2, VolumeX, type LucideIcon } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useEffect, useState, type ReactNode } from 'react';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { cn } from '../lib/cn';
import { useEngine } from '../lib/engine';
import { useMusic } from './MusicPlayer';
import { onOpenLogs } from '../lib/logsPanel';
import { isDemo } from '../lib/sg';
import { useTheme } from '../lib/theme';
import { Credits } from './Credits';
import { LogConsole } from './LogConsole';
import { AUTHOR, Wordmark } from './layout';
import { UpdateButton } from './UpdateButton';
import { Changelog } from './WhatsNew';

export type NavItem = {
  id: string;
  label: string;
  icon: LucideIcon;
  /** Shown at the right of the item: a count, or where a step stands. */
  state?: 'done' | 'busy' | 'failed' | null;
  count?: number;
  hint?: string;
  disabled?: boolean;
};

function useNarrow(query = '(max-width: 1099px)') {
  const [m, setM] = useState(() => typeof matchMedia !== 'undefined' && matchMedia(query).matches);
  useEffect(() => {
    const mq = matchMedia(query);
    const on = () => setM(mq.matches);
    mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, [query]);
  return m;
}

/**
 * The left column: the app's name, the list you move through (the seven steps, or the editor's sections while
 * editing), and at the bottom the PS5 this is talking to, credits, changelog, theme and version. Narrow windows get
 * icons only, with the names in tooltips.
 */
export function AppSidebar({ title, items, active, onPick }: { title: string; items: NavItem[]; active: string | null; onPick: (id: string) => void }) {
  const narrow = useNarrow();
  const { state, offline } = useEngine();
  const { theme, toggle } = useTheme();
  const music = useMusic();
  const [credits, setCredits] = useState(false);
  const [log, setLog] = useState(false);
  const [logs, setLogs] = useState(false);
  // Let an error popup (or anything else) open the Logs panel.
  useEffect(() => onOpenLogs(() => setLogs(true)), []);
  const ps5 = state?.console;
  const live = !!ps5 && !offline;

  return (
    <aside className={cn('flex h-full shrink-0 flex-col transition-[width] duration-300', narrow ? 'w-[76px]' : 'w-[248px]')} aria-label="Navigation">
      <Credits open={credits} onClose={() => setCredits(false)} />
      <Changelog open={log} onClose={() => setLog(false)} />
      <LogConsole open={logs} onClose={() => setLogs(false)} />

      <div className={cn('drag flex h-[68px] shrink-0 items-center', narrow ? 'justify-center' : 'px-[26px]')}>
        {narrow ? (
          <Wordmark short className="text-[14px]" />
        ) : (
          <span className="flex min-w-0 flex-col leading-none">
            <Wordmark className="text-[17px]" />
            <span className="mt-2 text-[11.5px] text-muted-foreground">
              by {AUTHOR}
              {isDemo() && <span className="ml-1.5 rounded border border-dashed border-line-strong px-1 font-mono text-[10px]">demo</span>}
            </span>
          </span>
        )}
      </div>

      <nav className="min-h-0 flex-1 overflow-y-auto px-3 pt-4" aria-label={title}>
        {!narrow && <span className="mb-2 block px-3 text-[11px] font-medium tracking-[0.12em] text-muted-foreground/80 uppercase">{title}</span>}
        <ul className="flex flex-col gap-1">
          {items.map((it, i) => {
            const on = it.id === active;
            const Icon = it.icon;
            return (
              <motion.li
                key={it.id}
                className="relative"
                initial={{ opacity: 0, x: -10 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ delay: 0.1 + i * 0.035, duration: 0.4, ease: [0.2, 0.7, 0.2, 1] }}
              >
                {on && (
                  <motion.span
                    layoutId="nav-edge"
                    className="absolute top-1/2 -left-3 h-6 w-1 -translate-y-1/2 rounded-r-full bg-primary"
                    transition={{ type: 'spring', stiffness: 480, damping: 38 }}
                  />
                )}
                <Tip show={narrow} label={it.hint ? `${it.label} · ${it.hint}` : it.label}>
                  <button
                    type="button"
                    onClick={() => !it.disabled && !on && onPick(it.id)}
                    aria-label={narrow ? it.label : undefined}
                    aria-current={on ? 'page' : undefined}
                    aria-disabled={it.disabled}
                    className={cn(
                      'relative flex h-11 w-full items-center gap-3.5 rounded-xl text-left text-[15px] transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring',
                      narrow ? 'justify-center' : 'px-3.5',
                      on ? 'font-medium text-foreground' : it.disabled ? 'cursor-default text-muted-foreground/50' : 'text-muted-foreground hover:bg-tint/[0.04] hover:text-foreground',
                    )}
                  >
                    {on && (
                      <motion.span
                        layoutId="nav-pill"
                        className="absolute inset-0 rounded-xl bg-tint/[0.065]"
                        transition={{ type: 'spring', stiffness: 480, damping: 38 }}
                      />
                    )}
                    <Icon className={cn('relative size-[19px] shrink-0', on && 'text-primary')} strokeWidth={1.75} />
                    {!narrow && <span className="relative min-w-0 flex-1 truncate">{it.label}</span>}
                    <Mark2 item={it} narrow={narrow} />
                  </button>
                </Tip>
              </motion.li>
            );
          })}
        </ul>
      </nav>

      <div className={cn('flex shrink-0 flex-col gap-3 p-3', narrow && 'items-center')}>
        <Tip show={narrow} label={offline ? 'Engine not running' : ps5 ? `${ps5.name || 'PS5'} · ${ps5.host}` : 'No PS5 connected'}>
          <div className={cn('flex items-center gap-3 rounded-xl bg-tint/[0.035]', narrow ? 'size-11 justify-center' : 'px-3.5 py-2.5')}>
            <span className="relative grid shrink-0 place-items-center">
              <Gamepad2 className={cn('size-[18px]', live ? 'text-ok' : 'text-muted-foreground')} strokeWidth={1.75} />
              <span className={cn('absolute -right-1 -bottom-0.5 size-2 rounded-full ring-2 ring-chrome', offline ? 'bg-bad' : live ? 'bg-ok' : 'bg-line-strong')} />
            </span>
            {!narrow && (
              <span className="flex min-w-0 flex-col leading-tight">
                <span className="truncate text-[13px]">{offline ? 'Engine not running' : ps5 ? ps5.name || 'PS5' : 'No PS5 yet'}</span>
                <span className="tabular truncate font-mono text-[11px] text-muted-foreground">{offline ? 'Start it to continue' : ps5 ? ps5.host : state ? `Engine ${state.version}` : 'Starting…'}</span>
              </span>
            )}
          </div>
        </Tip>
        <div className={cn('flex items-center gap-0.5', narrow ? 'flex-col' : 'px-1')}>
          <Icon label="Changelog" onClick={() => setLog(true)}>
            <History className="size-[17px]" strokeWidth={1.75} />
          </Icon>
          <Icon label="Credits" onClick={() => setCredits(true)}>
            <ScrollText className="size-[17px]" strokeWidth={1.75} />
          </Icon>
          <Icon label="Logs" onClick={() => setLogs(true)}>
            <Terminal className="size-[17px]" strokeWidth={1.75} />
          </Icon>
          {music && (
            <Icon label={music.on ? 'Turn music off' : 'Turn music on'} onClick={music.toggle}>
              {music.on ? <Volume2 className="size-[17px]" strokeWidth={1.75} /> : <VolumeX className="size-[17px]" strokeWidth={1.75} />}
            </Icon>
          )}
          <Icon label={theme === 'dark' ? 'Light theme' : 'Dark theme'} onClick={toggle}>
            <AnimatePresence mode="wait" initial={false}>
              <motion.span
                key={theme}
                initial={{ rotate: -90, scale: 0.5, opacity: 0 }}
                animate={{ rotate: 0, scale: 1, opacity: 1 }}
                exit={{ rotate: 90, scale: 0.5, opacity: 0 }}
                transition={{ duration: 0.2 }}
                className="grid place-items-center"
              >
                {theme === 'dark' ? <Sun className="size-[17px]" strokeWidth={1.75} /> : <Moon className="size-[17px]" strokeWidth={1.75} />}
              </motion.span>
            </AnimatePresence>
          </Icon>
          {!narrow && (
            <span className="ml-auto text-[11.5px]">
              <UpdateButton />
            </span>
          )}
        </div>
      </div>
    </aside>
  );
}

/** A step's state, or a section's count of picked changes, at the right of the item. */
function Mark2({ item, narrow }: { item: NavItem; narrow: boolean }) {
  const pos = narrow ? 'absolute top-1.5 right-1.5' : 'relative';
  if (item.state === 'failed') return <AlertTriangle className={cn('size-4 text-bad', pos)} />;
  if (item.state === 'busy') return <span className={cn('sg-loader size-4', pos)} aria-hidden="true" />;
  if (item.state === 'done')
    return narrow ? (
      <span className={cn('size-2 rounded-full bg-ok', pos)} />
    ) : (
      <span className="relative grid size-5 place-items-center rounded-full bg-ok-soft text-ok">
        <Check className="size-3" strokeWidth={3} />
      </span>
    );
  if (item.count)
    return (
      <span className={cn('tabular grid h-5 min-w-5 place-items-center rounded-full bg-primary px-1.5 text-[11px] font-semibold text-primary-foreground', narrow ? 'absolute top-0.5 right-0.5 h-4 min-w-4 text-[10px]' : 'relative')}>
        {item.count}
      </span>
    );
  return null;
}

function Tip({ show, label, children }: { show: boolean; label: ReactNode; children: ReactNode }) {
  if (!show) return <>{children}</>;
  return (
    <Tooltip>
      <TooltipTrigger asChild>{children}</TooltipTrigger>
      <TooltipContent side="right" sideOffset={10}>
        {label}
      </TooltipContent>
    </Tooltip>
  );
}

function Icon({ label, onClick, children }: { label: string; onClick: () => void; children: ReactNode }) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <button
          type="button"
          onClick={onClick}
          aria-label={label}
          className="grid size-9 place-items-center rounded-lg text-muted-foreground transition-colors hover:bg-tint/[0.06] hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
        >
          {children}
        </button>
      </TooltipTrigger>
      <TooltipContent side="top" sideOffset={6}>
        {label}
      </TooltipContent>
    </Tooltip>
  );
}

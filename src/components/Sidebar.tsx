import { AlertTriangle, Check, Gamepad2, LoaderCircle, PanelLeftClose, PanelLeftOpen, ScrollText, History } from 'lucide-react';
import { motion } from 'motion/react';
import { useEffect, useState, type ReactNode } from 'react';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { cn } from '../lib/cn';
import { useEngine } from '../lib/engine';
import { isDemo } from '../lib/sg';
import type { StepId, StepInfo } from '../lib/steps';
import { Credits } from './Credits';
import { APP_NAME, Mark } from './layout';
import { Changelog } from './WhatsNew';
import { UpdateButton } from './UpdateButton';

const COLLAPSE_KEY = 'sidesave-sidebar-collapsed';

function useNarrow(query = '(max-width: 899px)') {
  const [m, setM] = useState(() => typeof matchMedia !== 'undefined' && matchMedia(query).matches);
  useEffect(() => {
    const mq = matchMedia(query);
    const on = () => setM(mq.matches);
    mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, [query]);
  return m;
}

/** Tooltip only while the sidebar shows icons. */
function Tip({ show, label, children }: { show: boolean; label: ReactNode; children: ReactNode }) {
  if (!show) return <>{children}</>;
  return (
    <Tooltip>
      <TooltipTrigger asChild>{children}</TooltipTrigger>
      <TooltipContent side="right" sideOffset={10} className="max-w-[240px]">
        {label}
      </TooltipContent>
    </Tooltip>
  );
}

/** Where a step stands, as one small mark: done, working, failed, the one you're on, or still to come. */
function StepMark({ s, n, current }: { s: StepInfo; n: number; current: boolean }) {
  const Icon = s.icon;
  if (s.failed)
    return (
      <span className="grid size-6 shrink-0 place-items-center rounded-full bg-bad-soft text-bad ring-1 ring-bad/40">
        <AlertTriangle className="size-3" strokeWidth={2.5} />
      </span>
    );
  if (s.busy)
    return (
      <span className="relative grid size-6 shrink-0 place-items-center text-primary">
        <LoaderCircle className="absolute inset-0 size-6 animate-spin" strokeWidth={1.5} aria-hidden="true" />
        <Icon className="size-3" strokeWidth={2.25} />
      </span>
    );
  if (s.done)
    return (
      <span className={cn('grid size-6 shrink-0 place-items-center rounded-full bg-ok text-[#06140c]', current && 'ring-2 ring-ok/30 ring-offset-0')}>
        <Check className="size-3.5" strokeWidth={3} />
      </span>
    );
  if (current)
    return (
      <span className="grid size-6 shrink-0 place-items-center rounded-full bg-primary text-primary-foreground shadow-[0_0_18px_-2px_rgb(255_122_77/0.75)]">
        <Icon className="size-3" strokeWidth={2.5} />
      </span>
    );
  return (
    <span className="tabular grid size-6 shrink-0 place-items-center rounded-full font-mono text-[10.5px] text-muted-foreground ring-1 ring-line-strong">{n}</span>
  );
}

export function Sidebar({ steps, current, locked, onGo }: { steps: StepInfo[]; current: StepId | null; locked: boolean; onGo: (id: StepId) => void }) {
  const { state, offline } = useEngine();
  const narrow = useNarrow();
  const [folded, setFolded] = useState(() => {
    try {
      return localStorage.getItem(COLLAPSE_KEY) === '1';
    } catch {
      return false;
    }
  });
  const [credits, setCredits] = useState(false);
  const [log, setLog] = useState(false);
  const collapsed = narrow || folded;
  const fold = () => {
    setFolded(!folded);
    try {
      localStorage.setItem(COLLAPSE_KEY, folded ? '0' : '1');
    } catch {
      /* storage unavailable */
    }
  };

  const doneCount = steps.filter((s) => s.done).length;
  const ps5 = state?.console;

  return (
    <motion.aside
      initial={false}
      animate={{ width: collapsed ? 72 : 248 }}
      transition={{ type: 'spring', stiffness: 380, damping: 38 }}
      className="relative z-20 flex h-full shrink-0 flex-col overflow-hidden border-r border-white/[0.06] bg-[rgb(9_10_13/0.82)] backdrop-blur-2xl"
      aria-label="Sidesave"
    >
      <Credits open={credits} onClose={() => setCredits(false)} />
      <Changelog open={log} onClose={() => setLog(false)} />

      <div className={cn('flex h-14 shrink-0 items-center gap-2.5', collapsed ? 'justify-center px-0' : 'px-4')}>
        <Mark className="shrink-0" />
        {!collapsed && (
          <>
            <span className="font-heading text-[16.5px] font-semibold tracking-[-0.01em]">{APP_NAME}</span>
            {isDemo() && <span className="rounded-md border border-dashed border-line-strong px-1.5 py-px font-mono text-[10.5px] text-muted-foreground">demo</span>}
            {!narrow && (
              <button
                type="button"
                onClick={fold}
                aria-label="Show icons only"
                className="ml-auto grid size-8 place-items-center rounded-lg text-muted-foreground hover:bg-white/[0.06] hover:text-foreground"
              >
                <PanelLeftClose className="size-4" />
              </button>
            )}
          </>
        )}
      </div>
      {collapsed && !narrow && (
        <button
          type="button"
          onClick={fold}
          aria-label="Show the full sidebar"
          className="mx-auto mb-1 grid size-8 place-items-center rounded-lg text-muted-foreground hover:bg-white/[0.06] hover:text-foreground"
        >
          <PanelLeftOpen className="size-4" />
        </button>
      )}

      {/* Progress: how many of the seven steps the engine reports as done. */}
      <div className={cn('shrink-0', collapsed ? 'px-3 pt-2 pb-3' : 'px-4 pt-3 pb-4')} aria-label={`${doneCount} of ${steps.length} steps done`}>
        {!collapsed && (
          <div className="mb-2 flex items-baseline justify-between">
            <span className="text-[11px] font-medium tracking-[0.12em] text-muted-foreground uppercase">Progress</span>
            <span className="tabular font-mono text-[11.5px] text-foreground/80">
              {doneCount}
              <span className="text-muted-foreground">/{steps.length}</span>
            </span>
          </div>
        )}
        {collapsed && (
          <span className="tabular block text-center font-mono text-[11px] text-foreground/80">
            {doneCount}
            <span className="text-muted-foreground">/{steps.length}</span>
          </span>
        )}
        <div className={cn('flex gap-[3px]', collapsed && 'hidden')}>
          {steps.map((s) => (
            <span
              key={s.id}
              className={cn(
                'rounded-full transition-colors duration-500',
                collapsed ? 'h-[3px] w-6' : 'h-[3px] flex-1',
                s.failed ? 'bg-bad' : s.done ? 'bg-ok' : s.busy ? 'bg-primary' : s.id === current ? 'bg-primary/50' : 'bg-white/[0.09]',
              )}
            />
          ))}
        </div>
      </div>

      <nav className="min-h-0 flex-1 overflow-y-auto px-3" aria-label="Steps">
        {!collapsed && <span className="mb-1.5 block px-2 text-[11px] font-medium tracking-[0.12em] text-muted-foreground uppercase">Steps</span>}
        <ol className="flex flex-col">
          {steps.map((s, i) => {
            const now = s.id === current;
            const can = !locked && s.open && s.id !== 'send' && !now;
            const last = i === steps.length - 1;
            return (
              <li key={s.id} className="relative">
                {!last && !collapsed && (
                  <span
                    aria-hidden="true"
                    className={cn('absolute top-[38px] bottom-[-6px] left-[21px] w-px transition-colors duration-500', s.done ? 'bg-ok/35' : 'bg-white/[0.08]')}
                  />
                )}
                <Tip show={collapsed} label={<span className="flex flex-col"><span className="font-medium">{s.label}</span><span className="opacity-70">{s.detail}</span></span>}>
                  <button
                    type="button"
                    onClick={() => can && onGo(s.id)}
                    aria-current={now ? 'step' : undefined}
                    aria-disabled={!can && !now}
                    className={cn(
                      'group relative my-[3px] flex w-full items-center gap-3 rounded-xl text-left transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring',
                      collapsed ? 'h-11 justify-center' : 'px-2.5 py-2',
                      can && 'hover:bg-white/[0.04]',
                      !can && !now && 'cursor-default',
                    )}
                  >
                    {now && (
                      <motion.span
                        layoutId="nav-current"
                        className="absolute inset-0 rounded-xl bg-white/[0.07] ring-1 ring-white/[0.07]"
                        transition={{ type: 'spring', stiffness: 420, damping: 36 }}
                      />
                    )}
                    <span className="relative">
                      <StepMark s={s} n={i + 1} current={now} />
                    </span>
                    {!collapsed && (
                      <span className="relative flex min-w-0 flex-1 flex-col leading-tight">
                        <span className={cn('text-[13.5px]', now ? 'font-medium text-foreground' : s.done || s.open ? 'text-foreground/85' : 'text-muted-foreground')}>{s.label}</span>
                        <span className={cn('mt-0.5 truncate text-[11.5px]', s.failed ? 'text-bad' : s.busy ? 'text-primary' : 'text-muted-foreground')}>{s.failed ? 'Stopped. Open it to see why' : s.detail}</span>
                      </span>
                    )}
                  </button>
                </Tip>
              </li>
            );
          })}
        </ol>
      </nav>

      <div className={cn('flex shrink-0 flex-col gap-2 border-t border-white/[0.06] py-3', collapsed ? 'items-center px-2' : 'px-3')}>
        <Tip show={collapsed} label={offline ? 'Engine not running' : ps5 ? `${ps5.name || 'PS5'} · ${ps5.host}` : 'No PS5 connected'}>
          <div
            className={cn(
              'flex items-center gap-3 rounded-xl',
              collapsed ? 'size-10 justify-center' : 'h-12 px-3',
              ps5 && !offline ? 'bg-ok-soft/60 ring-1 ring-ok/15' : 'bg-white/[0.03]',
            )}
          >
            <span className="relative grid size-5 shrink-0 place-items-center">
              <Gamepad2 className={cn('size-[17px]', ps5 && !offline ? 'text-ok' : 'text-muted-foreground')} />
              <span className="absolute -right-0.5 -bottom-0.5 flex size-2">
                {ps5 && !offline && <span className="absolute inset-0 animate-ping rounded-full bg-ok/60" />}
                <span className={cn('relative size-2 rounded-full ring-2 ring-[rgb(9_10_13)]', offline ? 'bg-bad' : ps5 ? 'bg-ok' : 'bg-line-strong')} />
              </span>
            </span>
            {!collapsed && (
              <span className="flex min-w-0 flex-col leading-tight">
                <span className="truncate text-[13px]">{offline ? 'Engine not running' : ps5 ? ps5.name || 'PS5' : 'No PS5 connected'}</span>
                <span className="tabular truncate font-mono text-[11px] text-muted-foreground">
                  {offline ? 'Start it to continue' : ps5 ? ps5.host : state ? `Engine ${state.version}` : 'Starting the engine…'}
                </span>
              </span>
            )}
          </div>
        </Tip>

        <Tip show={collapsed} label="Changelog">
          <button
            type="button"
            onClick={() => setLog(true)}
            aria-label="Changelog"
            className={cn(
              'flex items-center gap-3 rounded-xl border border-line bg-white/[0.03] text-left transition-colors hover:border-line-strong hover:bg-white/[0.06]',
              collapsed ? 'size-10 justify-center' : 'px-3 py-2.5',
            )}
          >
            <History className="size-4 shrink-0 text-primary" />
            {!collapsed && (
              <span className="flex min-w-0 flex-col">
                <span className="text-[13px] font-medium">Changelog</span>
                <span className="truncate text-[11.5px] text-muted-foreground">Every update and what it changed</span>
              </span>
            )}
          </button>
        </Tip>

        <div className={cn('flex items-center gap-2', collapsed ? 'flex-col' : 'flex-wrap justify-between pt-1')}>
          <Tip show={collapsed} label="Credits">
            <button
              type="button"
              onClick={() => setCredits(true)}
              aria-label="Credits"
              className={cn(
                'flex h-8 items-center gap-2 rounded-lg text-[12.5px] text-muted-foreground hover:bg-white/[0.06] hover:text-foreground',
                collapsed ? 'w-10 justify-center' : 'px-2',
              )}
            >
              <ScrollText className="size-3.5" />
              {!collapsed && 'Credits'}
            </button>
          </Tip>
          {!collapsed && <UpdateButton />}
        </div>
        {collapsed && <UpdateButton collapsed />}
      </div>
    </motion.aside>
  );
}

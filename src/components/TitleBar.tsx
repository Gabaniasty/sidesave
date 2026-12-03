import { AlertTriangle, Check, History, LoaderCircle, Moon, Sun } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useState, type ReactNode } from 'react';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { cn } from '../lib/cn';
import { isDemo } from '../lib/sg';
import type { StepId, StepInfo } from '../lib/steps';
import { useTheme } from '../lib/theme';
import { APP_NAME, Mark } from './layout';
import { Changelog } from './WhatsNew';

type Track = { steps: StepInfo[]; current: StepId | null; locked: boolean; onGo: (id: StepId) => void };

/**
 * The window's one top bar: the app, the seven steps as a track you can click back through, and the changelog and
 * theme buttons. The desktop window has no system frame: this bar is what you drag, and Windows draws its minimise /
 * maximise / close buttons over the right end (electron/main.cjs, titleBarOverlay), so that end stays empty.
 */
export function TitleBar({ track }: { track?: Track }) {
  const { theme, toggle } = useTheme();
  const [log, setLog] = useState(false);
  const desktop = !!window.sidesave;
  const dark = theme === 'dark';

  return (
    <div className="drag relative z-30 flex h-12 shrink-0 items-center gap-3 border-b border-tint/[0.07] bg-chrome pl-3.5 select-none">
      <Changelog open={log} onClose={() => setLog(false)} />
      <div className="flex shrink-0 items-center gap-2.5">
        <Mark className="size-[22px] rounded-[7px]" />
        <span className="hidden font-heading text-[14px] font-semibold tracking-[-0.01em] min-[1100px]:inline">{APP_NAME}</span>
        {isDemo() && <span className="rounded-md border border-dashed border-line-strong px-1.5 py-px font-mono text-[10.5px] text-muted-foreground">demo</span>}
      </div>

      <div className="flex min-w-0 flex-1 justify-center">{track && <StepTrack {...track} />}</div>

      <div className="no-drag flex shrink-0 items-center gap-0.5 pr-2" style={desktop ? { marginRight: 138 } : undefined}>
        <BarButton label="Changelog" onClick={() => setLog(true)}>
          <History className="size-[15px]" />
        </BarButton>
        <BarButton label={dark ? 'Light theme' : 'Dark theme'} onClick={toggle}>
          <AnimatePresence mode="wait" initial={false}>
            <motion.span
              key={theme}
              initial={{ rotate: -90, scale: 0.5, opacity: 0 }}
              animate={{ rotate: 0, scale: 1, opacity: 1 }}
              exit={{ rotate: 90, scale: 0.5, opacity: 0 }}
              transition={{ duration: 0.2 }}
              className="grid place-items-center"
            >
              {dark ? <Sun className="size-[15px]" /> : <Moon className="size-[15px]" />}
            </motion.span>
          </AnimatePresence>
        </BarButton>
      </div>
    </div>
  );
}

/** The seven steps in a row. Wide windows show every label; narrower ones only the current step's. */
function StepTrack({ steps, current, locked, onGo }: Track) {
  return (
    <ol className="no-drag flex min-w-0 items-center gap-1 overflow-hidden rounded-full border border-tint/[0.07] bg-tint/[0.03] p-1" aria-label="Steps">
      {steps.map((s, i) => {
        const now = s.id === current;
        const can = !locked && s.open && s.id !== 'send' && !now;
        return (
          <li key={s.id} className="flex items-center gap-1">
            {i > 0 && <span aria-hidden="true" className={cn('h-px w-2 transition-colors duration-500 min-[1360px]:w-3', s.done || now ? 'bg-ok/50' : 'bg-tint/[0.12]')} />}
            <Tip label={now ? null : <span className="flex flex-col"><span className="font-medium">{s.label}</span><span className="opacity-70">{s.failed ? 'Stopped. Open it to see why' : s.detail}</span></span>}>
              <button
                type="button"
                onClick={() => can && onGo(s.id)}
                aria-current={now ? 'step' : undefined}
                aria-label={`${i + 1}. ${s.label}`}
                aria-disabled={!can && !now}
                className={cn(
                  'relative flex h-8 items-center gap-2 rounded-full text-[12.5px] whitespace-nowrap transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring',
                  now ? 'pr-3.5 pl-1 text-foreground' : 'px-1 min-[1360px]:pr-3',
                  can ? 'text-foreground/80 hover:bg-tint/[0.06]' : !now && 'cursor-default text-muted-foreground',
                )}
              >
                {now && (
                  <motion.span
                    layoutId="track-now"
                    className="absolute inset-0 rounded-full bg-tint/[0.08] ring-1 ring-tint/[0.08]"
                    transition={{ type: 'spring', stiffness: 420, damping: 36 }}
                  />
                )}
                <span className="relative">
                  <Dot s={s} n={i + 1} now={now} />
                </span>
                <span className={cn('relative', now ? 'font-medium' : 'hidden min-[1360px]:inline')}>{s.label}</span>
              </button>
            </Tip>
          </li>
        );
      })}
    </ol>
  );
}

/** Where a step stands, as one small mark: failed, working, done, the one you're on, or still to come. */
function Dot({ s, n, now }: { s: StepInfo; n: number; now: boolean }) {
  const Icon = s.icon;
  if (s.failed)
    return (
      <span className="grid size-6 place-items-center rounded-full bg-bad-soft text-bad ring-1 ring-bad/40">
        <AlertTriangle className="size-3" strokeWidth={2.5} />
      </span>
    );
  if (s.busy)
    return (
      <span className="relative grid size-6 place-items-center text-primary">
        <LoaderCircle className="absolute inset-0 size-6 animate-spin" strokeWidth={1.5} aria-hidden="true" />
        <Icon className="size-3" strokeWidth={2.25} />
      </span>
    );
  if (now)
    return (
      <span className="grid size-6 place-items-center rounded-full bg-primary text-primary-foreground shadow-[0_0_16px_-2px_var(--glow)]">
        <Icon className="size-3" strokeWidth={2.5} />
      </span>
    );
  if (s.done)
    return (
      <span className="grid size-6 place-items-center rounded-full bg-ok text-background">
        <Check className="size-3.5" strokeWidth={3} />
      </span>
    );
  return <span className="tabular grid size-6 place-items-center rounded-full font-mono text-[10.5px] ring-1 ring-line-strong">{n}</span>;
}

function Tip({ label, children }: { label: ReactNode; children: ReactNode }) {
  if (!label) return <>{children}</>;
  return (
    <Tooltip>
      <TooltipTrigger asChild>{children}</TooltipTrigger>
      <TooltipContent side="bottom" sideOffset={8} className="max-w-[260px]">
        {label}
      </TooltipContent>
    </Tooltip>
  );
}

function BarButton({ label, onClick, children }: { label: string; onClick: () => void; children: ReactNode }) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <button
          type="button"
          onClick={onClick}
          aria-label={label}
          className="grid size-8 place-items-center rounded-lg text-muted-foreground transition-colors hover:bg-tint/[0.07] hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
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

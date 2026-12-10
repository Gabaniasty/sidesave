import { Cloud, CloudOff, Hourglass, Play, RotateCw, ServerCrash, Timer, X } from 'lucide-react';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { cn } from '../lib/cn';
import { useEngine } from '../lib/engine';
import { agoText, checkGarlic, useGarlicStatus, type GarlicLevel, type GarlicStatus } from '../lib/garlicStatus';
import { isDemo } from '../lib/sg';
import { Button } from './ui';

const DOT: Record<GarlicLevel, string> = {
  ok: 'bg-ok',
  slow: 'bg-sun',
  busy: 'bg-warn',
  limited: 'bg-warn',
  down: 'bg-bad',
  checking: 'bg-line-strong',
  unknown: 'bg-line-strong',
};
const TEXT: Record<GarlicLevel, string> = {
  ok: 'text-ok',
  slow: 'text-sun',
  busy: 'text-warn',
  limited: 'text-warn',
  down: 'text-bad',
  checking: 'text-muted-foreground',
  unknown: 'text-muted-foreground',
};

/** The app-wide GarlicSaves status. */
export function useGarlic(): GarlicStatus {
  const { state, offline } = useEngine();
  return useGarlicStatus(state, offline);
}

/** Just two answers for the player: GarlicSaves is online, or it's down. Nothing until the first answer is in. */
export function onlineOrDown(s: GarlicStatus): { level: 'ok' | 'down'; word: string; title: string; detail: string } | null {
  if (s.level === 'down') return { level: 'down', word: 'Down', title: s.title, detail: s.detail };
  if (s.level === 'unknown' || (s.checkedAt == null && s.level === 'checking')) return null;
  return { level: 'ok', word: 'Online', title: 'GarlicSaves is online', detail: 'GarlicSaves is answering. You can copy and send saves.' };
}

/** The status light in the top bar: is GarlicSaves online or down? Hover for why, click to check again. */
export function GarlicPill({ className }: { className?: string }) {
  const s = useGarlic();
  const o = onlineOrDown(s);
  if (!o) return null;
  const g = { ...s, ...o };
  const Icon = g.level === 'down' ? CloudOff : Cloud;
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <button
          type="button"
          onClick={() => void checkGarlic()}
          aria-label={`${g.title}. Click to check again.`}
          className={cn('no-drag flex h-8 items-center gap-2 rounded-full border border-line bg-panel px-3 transition-colors duration-300 hover:border-line-strong focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none', className)}
        >
          <span className="relative flex size-2">
            {g.level === 'ok' && !g.checking && <span className={cn('absolute inset-0 animate-ping rounded-full opacity-40 [animation-duration:2.4s]', DOT[g.level])} />}
            <span className={cn('relative size-2 rounded-full', DOT[g.level], g.checking && 'animate-pulse')} />
          </span>
          <Icon className="hidden" aria-hidden="true" />
          <span className="hidden text-[12px] text-muted-foreground lg:inline">
            GarlicSaves <span className={cn('font-medium', TEXT[g.level])}>{g.word}</span>
          </span>
        </button>
      </TooltipTrigger>
      <TooltipContent side="bottom" sideOffset={8} className="max-w-[300px]">
        <div className="flex flex-col gap-1 py-0.5">
          <span className="font-medium">{g.title}</span>
          <span className="opacity-80">{g.detail}</span>
          <span className="mt-1 opacity-60">{g.checking ? 'Checking now…' : `${agoText(g.checkedAt)} · click to check again`}</span>
        </div>
      </TooltipContent>
    </Tooltip>
  );
}

/** A note on the Copy screen when GarlicSaves isn't fully well (and the player isn't already in line). */
export function GarlicNote({ status }: { status: GarlicStatus }) {
  if (status.level !== 'down') return null;
  return (
    <div className="flex gap-3 rounded-xl border border-bad/30 bg-bad-soft/40 px-4 py-3 text-[13.5px] leading-relaxed">
      <ServerCrash className="mt-0.5 size-4 shrink-0 text-bad" />
      <span>
        <span className="font-medium">{status.title}.</span> {status.detail}
      </span>
    </div>
  );
}

type Line = { wait: number; tries: number; since: number; phase: 'waiting' | 'checking' | 'decide' };

/** Seconds to wait before the next look: what GarlicSaves asked for when it said, else growing tries with a random
 * spread, so everyone held at the same moment doesn't come back at the same second. */
function waitFor(s: GarlicStatus, tries: number): number {
  const spread = Math.random();
  let secs: number;
  if (s.seconds && s.seconds > 0) secs = s.seconds + 3 + spread * 25;
  else if (s.level === 'down') secs = Math.min(300, 60 * 1.5 ** tries) + spread * 30;
  else secs = Math.min(240, 40 * 1.5 ** tries) + spread * 30;
  return Math.max(3, Math.round(isDemo() ? secs / 8 : secs));
}

/** A desktop notification when it's the player's turn and the window isn't in front. */
function notifyTurn(text: string) {
  if (document.hasFocus()) return;
  try {
    if (typeof Notification !== 'undefined' && Notification.permission === 'granted') new Notification('GTA 6 Unlocks: your turn', { body: text, silent: false });
  } catch {
    /* no notifications here */
  }
}

/**
 * The waiting line: instead of firing a copy at GarlicSaves while it's down, limiting us or out of transfer keys (where
 * it would fail or get stuck halfway), the player is held here and the app starts by itself when GarlicSaves is ready.
 * Each copy of the app comes back after a random spread, so a crowd held at once doesn't hit GarlicSaves all together.
 */
export function useWaitingLine(status: GarlicStatus, start: () => unknown, turnText: string) {
  const [line, setLine] = useState<Line | null>(null);
  const startRef = useRef(start);
  startRef.current = start;
  const statusRef = useRef(status);
  statusRef.current = status;

  const go = () => {
    setLine(null);
    void startRef.current();
  };
  const join = () => {
    if (!statusRef.current.blocked) return go();
    setLine({ wait: waitFor(statusRef.current, 0), tries: 0, since: Date.now(), phase: 'waiting' });
  };
  const leave = () => setLine(null);

  // The countdown, then a fresh look at GarlicSaves.
  useEffect(() => {
    if (!line || line.phase !== 'waiting') return;
    if (line.wait <= 0) {
      setLine((l) => l && { ...l, phase: 'checking' });
      void checkGarlic().then(() => setLine((l) => l && l.phase === 'checking' ? { ...l, phase: 'decide' } : l));
      return;
    }
    const t = setTimeout(() => setLine((l) => (l && l.phase === 'waiting' ? { ...l, wait: l.wait - 1 } : l)), 1000);
    return () => clearTimeout(t);
  }, [line]);

  // After the look (and a beat for the engine's state to catch up): our turn, or wait some more.
  useEffect(() => {
    if (line?.phase !== 'decide') return;
    const t = setTimeout(() => {
      if (!statusRef.current.blocked) {
        notifyTurn(turnText);
        go();
      } else setLine((l) => l && { ...l, phase: 'waiting', tries: l.tries + 1, wait: waitFor(statusRef.current, l.tries + 1) });
    }, 1200);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [line?.phase]);

  // GarlicSaves came back while the player waits: go soon, but not everyone in the same second.
  useEffect(() => {
    if (!status.blocked) setLine((l) => (l && l.phase === 'waiting' && l.wait > 10 ? { ...l, wait: 3 + Math.floor(Math.random() * 8) } : l));
  }, [status.blocked]);

  return { line, join, leave, now: go };
}

const clock = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;

/** The card the player sees while in line. */
export function WaitingLineCard({ line, status, onNow, onLeave, children }: { line: Line; status: GarlicStatus; onNow: () => void; onLeave: () => void; children?: ReactNode }) {
  const waited = Math.max(0, Math.round((Date.now() - line.since) / 60_000));
  return (
    <div className="flex flex-col gap-3 rounded-2xl border border-line bg-subtle px-4 py-4">
      <div className="flex items-start gap-3">
        <span className="soft-pulse grid size-9 shrink-0 place-items-center rounded-full bg-select-soft text-select">
          <Hourglass className="size-[18px]" strokeWidth={2} />
        </span>
        <div className="flex min-w-0 flex-col gap-1">
          <span className="text-[15.5px] font-medium">You’re in line</span>
          <span className="text-[13.5px] leading-relaxed text-muted-foreground">
            {status.blocked ? `${status.title}. ` : 'GarlicSaves looks ready. '}
            {children}
          </span>
        </div>
      </div>
      <div className="flex items-center gap-2 rounded-xl bg-tint/[0.04] px-3 py-2 text-[13px]">
        {line.phase === 'waiting' ? (
          <>
            <Timer className="size-4 text-select" />
            <span className="flex-1">
              Next check in <span className="tabular font-medium">{clock(line.wait)}</span>
            </span>
          </>
        ) : (
          <>
            <RotateCw className="size-4 animate-spin text-select [animation-duration:1.6s]" />
            <span className="flex-1">Checking GarlicSaves…</span>
          </>
        )}
        <span className="text-muted-foreground">
          {line.tries ? `check ${line.tries + 1} · ` : ''}
          {waited ? `waiting ${waited} min` : 'just joined'}
        </span>
      </div>
      <div className="flex flex-wrap gap-2">
        <Button variant="secondary" size="sm" onClick={onNow}>
          <Play className="size-3.5" />
          Try now anyway
        </Button>
        <Button variant="ghost" size="sm" onClick={onLeave}>
          <X className="size-3.5" />
          Leave the line
        </Button>
      </div>
    </div>
  );
}

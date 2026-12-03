import { Gamepad2, ScrollText } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { cn } from '../lib/cn';
import { useEngine } from '../lib/engine';
import { Credits } from './Credits';
import { AUTHOR } from './layout';
import { UpdateButton } from './UpdateButton';

/** The thin strip along the bottom: the PS5 this is talking to, the save being edited, credits and the version. */
export function StatusBar({ center }: { center?: ReactNode }) {
  const { state, offline } = useEngine();
  const [credits, setCredits] = useState(false);
  const ps5 = state?.console;
  const live = !!ps5 && !offline;

  return (
    <footer className="relative z-30 flex h-8 shrink-0 items-center gap-4 border-t border-tint/[0.07] bg-chrome px-3.5 text-[11.5px]">
      <Credits open={credits} onClose={() => setCredits(false)} />
      <span className="flex min-w-0 items-center gap-2">
        <span className="relative flex size-2 shrink-0">
          {live && <span className="absolute inset-0 animate-ping rounded-full bg-ok/60" />}
          <span className={cn('relative size-2 rounded-full', offline ? 'bg-bad' : live ? 'bg-ok' : 'bg-line-strong')} />
        </span>
        <Gamepad2 className={cn('size-3.5 shrink-0', live ? 'text-ok' : 'text-muted-foreground')} />
        <span className="truncate">{offline ? 'Engine not running' : ps5 ? ps5.name || 'PS5' : state ? 'No PS5 connected' : 'Starting the engine…'}</span>
        {live && <span className="tabular hidden font-mono text-muted-foreground sm:inline">{ps5.host}</span>}
      </span>

      <span className="flex min-w-0 flex-1 justify-center">{center}</span>

      <span className="flex shrink-0 items-center gap-3">
        <button type="button" onClick={() => setCredits(true)} className="flex items-center gap-1.5 text-muted-foreground hover:text-foreground">
          <ScrollText className="size-3.5" />
          Credits
        </button>
        <span className="hidden text-muted-foreground md:inline">by {AUTHOR}</span>
        <UpdateButton />
      </span>
    </footer>
  );
}

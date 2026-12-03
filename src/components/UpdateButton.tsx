import { RotateCw } from 'lucide-react';
import { useEffect, useState } from 'react';
import { cn } from '../lib/cn';
import { Spinner } from './ui';

type Status = { state: 'idle' | 'checking' | 'latest' | 'downloading' | 'ready'; version: string | null; percent?: number };

declare global {
  interface Window {
    sidesave?: {
      version: () => Promise<string>;
      onUpdate: (cb: (s: Status) => void) => () => void;
      restartToUpdate: () => void;
      checkForUpdates: () => void;
      /** Matches the window's minimise/maximise/close buttons to the theme. */
      setTheme?: (t: 'light' | 'dark') => void;
      /** Fullscreen and window size, for the title bar. */
      isMaximized?: () => Promise<boolean>;
    };
  }
}

/** Shown only in the desktop app. A new version downloads in the background; this offers the restart. */
export function UpdateButton({ collapsed = false }: { collapsed?: boolean }) {
  const [s, setS] = useState<Status | null>(null);
  const [version, setVersion] = useState<string | null>(null);
  useEffect(() => {
    if (!window.sidesave) return;
    void window.sidesave.version().then(setVersion);
    return window.sidesave.onUpdate(setS);
  }, []);
  if (!window.sidesave) return null;

  if (s?.state === 'ready')
    return (
      <button
        type="button"
        onClick={() => window.sidesave!.restartToUpdate()}
        title={collapsed ? `Restart to update to ${s.version}` : undefined}
        className={cn(
          'flex h-9 items-center gap-2 rounded-xl bg-primary text-[12.5px] font-medium text-on-primary shadow-[0_8px_24px_-12px_rgb(255_122_77/0.9)] hover:opacity-90',
          collapsed ? 'w-10 justify-center' : 'w-full px-3',
        )}
      >
        <RotateCw className="size-3.5 shrink-0" />
        {!collapsed && <span className="truncate">Restart to update to {s.version}</span>}
      </button>
    );
  if (s?.state === 'downloading')
    return (
      <span className="flex flex-col gap-1.5 px-1" title={collapsed ? `Downloading ${s.version}` : undefined}>
        {!collapsed && (
          <span className="flex items-center gap-2 text-[12px] text-muted-foreground">
            <Spinner className="size-3" />
            <span className="truncate">Downloading {s.version}</span>
            {s.percent != null && <span className="tabular ml-auto font-mono">{s.percent}%</span>}
          </span>
        )}
        <span className="h-[3px] overflow-hidden rounded-full bg-tint/[0.08]">
          <span className="block h-full rounded-full bg-primary transition-[width] duration-500" style={{ width: `${s.percent ?? 0}%` }} />
        </span>
      </span>
    );
  return version ? <span className="tabular font-mono text-[11.5px] text-muted-foreground">v{version}</span> : null;
}

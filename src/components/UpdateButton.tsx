import { RotateCw } from 'lucide-react';
import { useEffect, useState } from 'react';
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
    };
  }
}

/**
 * The app's version in the status bar, and the update when there is one. Shown only in the desktop app: a new version
 * downloads in the background, then this offers the restart.
 */
export function UpdateButton() {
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
        className="flex h-6 items-center gap-1.5 rounded-full bg-primary px-2.5 text-[11.5px] font-medium text-primary-foreground hover:opacity-90"
      >
        <RotateCw className="size-3" />
        Restart to update to {s.version}
      </button>
    );
  if (s?.state === 'downloading')
    return (
      <span className="flex items-center gap-2 text-muted-foreground">
        <Spinner className="size-3" />
        Downloading {s.version}
        <span className="h-[3px] w-16 overflow-hidden rounded-full bg-tint/[0.1]">
          <span className="block h-full rounded-full bg-primary transition-[width] duration-500" style={{ width: `${s.percent ?? 0}%` }} />
        </span>
      </span>
    );
  return version ? <span className="tabular font-mono text-muted-foreground">v{version}</span> : null;
}

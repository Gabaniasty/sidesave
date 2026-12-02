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
    };
  }
}

/** Shown only in the desktop app. A new version downloads in the background; this offers the restart. */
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
        className="inline-flex h-8 items-center gap-2 rounded-lg bg-primary px-3 text-[13px] font-medium text-on-primary hover:opacity-90"
      >
        <RotateCw className="size-3.5" />
        Restart to update to {s.version}
      </button>
    );
  if (s?.state === 'downloading')
    return (
      <span className="flex items-center gap-2 text-[13px] text-muted-foreground">
        <Spinner className="size-3.5" />
        Downloading {s.version}
        {s.percent != null ? ` · ${s.percent}%` : ''}
      </span>
    );
  return version ? <span className="hidden text-[13px] text-muted-foreground md:inline">v{version}</span> : null;
}

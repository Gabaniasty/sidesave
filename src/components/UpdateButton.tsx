import { RotateCw } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useUpdate, type UpdateStatus } from '../lib/updates';
import { Spinner } from './ui';

declare global {
  interface Window {
    sidesave?: {
      version: () => Promise<string>;
      onUpdate: (cb: (s: UpdateStatus) => void) => () => void;
      restartToUpdate: () => void;
      checkForUpdates: () => void;
      /** Matches the window's minimise/maximise/close buttons to the theme. */
      setTheme?: (t: 'light' | 'dark') => void;
      /** Light window-button symbols while the intro's dark artwork fills the window. */
      setOverlay?: (s: 'light' | 'theme') => void;
    };
  }
}

/**
 * The app's version in the sidebar, and the update when there is one: its download progress, then the restart.
 * The bigger update card (UpdateNotice) says the same; this stays after the card is closed.
 */
export function UpdateButton() {
  const s = useUpdate();
  const [version, setVersion] = useState<string | null>(null);
  useEffect(() => {
    void window.sidesave?.version().then(setVersion);
  }, []);
  if (!window.sidesave && s.state === 'idle') return null;

  if (s.state === 'ready')
    return (
      <button
        type="button"
        onClick={() => window.sidesave?.restartToUpdate()}
        className="flex h-7 items-center gap-1.5 rounded-lg bg-primary px-2.5 text-[11.5px] font-medium text-primary-foreground hover:opacity-90"
      >
        <RotateCw className="size-3" />
        Restart
      </button>
    );
  if (s.state === 'downloading')
    return (
      <span className="flex items-center gap-1.5 text-muted-foreground" title={`Downloading ${s.version}`}>
        <Spinner className="size-3" />
        <span className="tabular">{s.percent ?? 0}%</span>
      </span>
    );
  return version ? <span className="tabular font-mono text-muted-foreground">v{version}</span> : null;
}

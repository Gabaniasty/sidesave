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
      /** The frameless window's own buttons: the app draws them and drives the real window through these. */
      win?: {
        minimize: () => void;
        toggleMaximize: () => void;
        close: () => void;
        isMaximized: () => Promise<boolean>;
        onMaximizeChange: (cb: (max: boolean) => void) => () => void;
      };
      /** Matches the window's minimise/maximise/close buttons to the theme. */
      setTheme?: (t: 'light' | 'dark') => void;
      /** Light window-button symbols while the intro's dark artwork fills the window. */
      setOverlay?: (s: 'light' | 'theme') => void;
      /** The engine log, for the in-app console and the support copy. */
      readLog?: () => Promise<{ appVersion: string; dir: string; current: string; previous: string; platform: string }>;
      /** Open the logs folder in the file manager. */
      openLogFolder?: () => void;
      /** Save the full log (both runs) to a file the user picks; returns the path, or null if cancelled. */
      saveLog?: () => Promise<string | null>;
      /** Write a dated log snapshot for a task that just failed; returns the saved path, or null. */
      saveErrorLog?: (info: { code?: string | null; stage?: string; kind?: string; message?: string }) => Promise<string | null>;
      /** Write a dated receipt every time a save edit (or restore) is applied; returns the saved path, or null. */
      saveEditLog?: (info: {
        kind?: string;
        save?: string;
        file?: string;
        status?: string;
        code?: string | null;
        message?: string | null;
        changes?: { group: string; label: string; value: string }[];
        payload?: unknown;
      }) => Promise<string | null>;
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

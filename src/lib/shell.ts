/**
 * What the desktop shell (electron/preload.cjs) offers the page, as window.sidesave. Missing in a plain browser (dev
 * and demo), so every use checks first. The browser version for macOS and Linux (scripts/package-browser.py) gets a
 * smaller one from lib/browserShell.ts: version, updates and network guidance, no window or log functions.
 */
import type { UpdateStatus } from './updates';

/** info: something only the player can check (the browser version can't look at the firewall), with how. */
export type NetVerdict = { id: string; status: 'fine' | 'fixed' | 'warn' | 'bad' | 'info'; title: string; detail: string; fix?: boolean };
export type NetCheck = {
  at: string;
  ms: number;
  garlic: { ok: boolean; mode: string | null; tries: { way: string; exit: number; http: number; ip: string; ms: number; err: string; wBroken?: boolean }[]; missingCurl?: boolean };
  dns: { v4: string[] | { error: string }; v6: string[] | { error: string } };
  windows: unknown;
  /** macOS / Linux: what electron/netcheck-posix.cjs read (Windows: absent). */
  platform?: string;
  system?: unknown;
  /** macOS / Linux: what the fix button says there (Windows keeps its own words). */
  fixHint?: { note: string; waiting: string; declined: string };
  verdict: NetVerdict[];
};
export type NetFix = { ok: boolean; declined?: boolean; steps: string[]; check: NetCheck };

declare global {
  interface Window {
    sidesave?: {
      version: () => Promise<string>;
      /** This computer's name (the profile in the top bar). */
      pcName?: () => Promise<string>;
      onUpdate: (cb: (s: UpdateStatus) => void) => () => void;
      restartToUpdate: () => void;
      checkForUpdates: () => void;
      retryUpdate?: () => void;
      runInstaller?: () => Promise<boolean>;
      manualUpdate?: () => void;
      netCheck?: () => Promise<NetCheck>;
      netFix?: () => Promise<NetFix>;
      saveReport?: () => Promise<string | null>;
      reportFindings?: () => Promise<string[]>;
      log?: (area: string, msg: string, data?: unknown) => void;
      showLogFile?: (which: 'app' | 'engine') => void;
      onEngine?: (cb: (s: { state: 'restarting' | 'running'; code?: number; restarted?: boolean }) => void) => () => void;
      /** The frameless window's own buttons: the app draws them and drives the real window through these. */
      win?: {
        minimize: () => void;
        toggleMaximize: () => void;
        close: () => void;
        isMaximized: () => Promise<boolean>;
        onMaximizeChange: (cb: (max: boolean) => void) => () => void;
      };
      /** The player's theme choice: kept by the shell (theme.json) for the next launch, and the window follows it. */
      setTheme?: (t: 'system' | 'light' | 'dark') => void;
      /** The theme choice the shell kept, known before the page loads (public/theme-boot.js reads it first). */
      themePref?: 'system' | 'light' | 'dark';
      /** Light window-button symbols while the intro's dark artwork fills the window. */
      setOverlay?: (s: 'light' | 'theme') => void;
      /** The engine log, for the in-app console and the support copy. */
      readLog?: () => Promise<{ appVersion: string; dir: string; current: string; previous: string; platform: string }>;
      openLogFolder?: () => void;
      /** The engine's data folder (every copy and its backup), and opening it in the file manager. */
      savesFolder?: () => Promise<string>;
      openSavesFolder?: () => void;
      saveLog?: () => Promise<string | null>;
      saveErrorLog?: (info: { code?: string | null; stage?: string; kind?: string; message?: string }) => Promise<string | null>;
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

/** Write a line to logs\app.log through the shell (no-op in a browser). */
export function shellLog(area: string, msg: string, data?: unknown) {
  try {
    window.sidesave?.log?.(area, msg, data);
  } catch {
    /* not in the desktop app */
  }
}

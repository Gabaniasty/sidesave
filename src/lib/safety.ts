import { useSyncExternalStore } from 'react';

/**
 * The safety net (0.4.2): remembers, on this PC, that the player deleted the GTA VI save on the PS5 and the save hasn't
 * gone back yet. Set the moment they tick "I deleted it", cleared when a send-back finishes. While it is set, the app
 * shows "Your PS5 is waiting for its saves" everywhere with a way back (My saves), so a send-back that GarlicSaves cut
 * short never looks like lost saves: every save is still on this computer, and one press sends it back.
 */
export type Waiting = {
  /** When the PS5 save was deleted (ms). */
  at: number;
  /** What was being sent: an edit, one save's original, or every original. */
  mode: 'edits' | 'restore' | 'restoreAll';
  /** The save that was being sent. */
  file: string;
  /** The copy (download) it belongs to, to tell whether that copy is still the one open. */
  selectionId?: string;
};

const KEY = 'gta6u-ps5-waiting-v1';
const subs = new Set<() => void>();
let cached: Waiting | null | undefined;

function read(): Waiting | null {
  if (cached !== undefined) return cached;
  try {
    const w = JSON.parse(localStorage.getItem(KEY) ?? 'null');
    cached = w && typeof w.at === 'number' && typeof w.file === 'string' ? (w as Waiting) : null;
  } catch {
    cached = null;
  }
  return cached;
}

export function setWaiting(w: Waiting | null) {
  cached = w;
  try {
    if (w) localStorage.setItem(KEY, JSON.stringify(w));
    else localStorage.removeItem(KEY);
  } catch {
    /* storage unavailable: kept for this run only */
  }
  subs.forEach((f) => f());
}

export const getWaiting = read;

export function useWaiting(): Waiting | null {
  return useSyncExternalStore(
    (f) => {
      subs.add(f);
      return () => subs.delete(f);
    },
    read,
    read,
  );
}

/** "20 Nov 2026, 14:05" for an engine download name ("20261120-140512"). */
export function backupDate(name: string): string {
  const m = /^(\d{4})(\d{2})(\d{2})-(\d{2})(\d{2})/.exec(name);
  if (!m) return name;
  const d = new Date(+m[1], +m[2] - 1, +m[3], +m[4], +m[5]);
  return d.toLocaleString(undefined, { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
}

/** Where the engine keeps every copy, per platform: the same rule as the engine's own (app.py, DATA). */
export function savesFolderGuess(): string {
  const ua = typeof navigator !== 'undefined' ? navigator.userAgent : '';
  if (/Mac/i.test(ua)) return '~/Library/Application Support/SaveGarage';
  if (/Linux/i.test(ua) && !/Android/i.test(ua)) return '~/.local/share/SaveGarage';
  return '%LOCALAPPDATA%\\SaveGarage';
}

/** Open the My saves screen from anywhere (the Help centre): the app's Flow listens. */
const openers = new Set<() => void>();
export const openMySaves = () => openers.forEach((f) => f());
export function onOpenMySaves(f: () => void) {
  openers.add(f);
  return () => {
    openers.delete(f);
  };
}

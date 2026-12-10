import { useSyncExternalStore } from 'react';

/**
 * The bell's notifications (0.5.0): what happened while you weren't looking, kept on this PC. Each has a key: a newer
 * notification with the same key replaces the older one (GarlicSaves down, then back up, is one line, not two).
 */
export type Note = {
  key: string;
  at: number;
  tone: 'ok' | 'warn' | 'bad' | 'info';
  title: string;
  body?: string;
  /** A screen to open from it (App maps it). */
  open?: 'saves' | 'help' | 'send' | 'copy';
  read: boolean;
};

const STORE = 'gta6u-notes-v1';
const subs = new Set<() => void>();
let notes: Note[] = load();

function load(): Note[] {
  try {
    const v = JSON.parse(localStorage.getItem(STORE) ?? '[]');
    return Array.isArray(v) ? v.slice(0, 30) : [];
  } catch {
    return [];
  }
}
function save() {
  try {
    localStorage.setItem(STORE, JSON.stringify(notes));
  } catch {
    /* kept for this run */
  }
  subs.forEach((f) => f());
}

export function notify(n: Omit<Note, 'at' | 'read'>) {
  notes = [{ ...n, at: Date.now(), read: false }, ...notes.filter((x) => x.key !== n.key)].slice(0, 30);
  save();
}
export function forget(key: string) {
  if (!notes.some((n) => n.key === key)) return;
  notes = notes.filter((n) => n.key !== key);
  save();
}
export function markAllRead() {
  if (!notes.some((n) => !n.read)) return;
  notes = notes.map((n) => ({ ...n, read: true }));
  save();
}
export function clearNotes() {
  notes = [];
  save();
}

export function useNotes(): Note[] {
  return useSyncExternalStore(
    (f) => {
      subs.add(f);
      return () => subs.delete(f);
    },
    () => notes,
    () => notes,
  );
}

/** "now", "5 min", "2 h", "3 d". */
export function ago(at: number): string {
  const s = Math.max(0, (Date.now() - at) / 1000);
  if (s < 60) return 'now';
  if (s < 3600) return `${Math.floor(s / 60)} min`;
  if (s < 86400) return `${Math.floor(s / 3600)} h`;
  return `${Math.floor(s / 86400)} d`;
}

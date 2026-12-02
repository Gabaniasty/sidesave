/**
 * The music player in the sidebar: the built-in generative track (./music.ts), music files the player picks on
 * this PC, or nothing. Picked files are kept in this app's IndexedDB on this computer only, so they are there the
 * next time; nothing is downloaded or sent anywhere, and the app ships no music of its own besides the built-in one.
 */
import { useSyncExternalStore } from 'react';
import { music } from './music';

export type MusicMode = 'builtin' | 'mine' | 'off';
export type Track = { id: string; name: string; type: string; size: number; added: number };
type Stored = Track & { blob: Blob };

type PlayerState = {
  mode: MusicMode;
  playing: boolean;
  volume: number;
  tracks: Track[];
  /** Index into `tracks` of the file playing (or next to play) under My music. */
  index: number;
  error: string | null;
};

const MODE_KEY = 'sidesave-music-mode';
const OLD_KEY = 'sidesave-music';
const VOL_KEY = 'sidesave-music-volume';

const read = (k: string) => {
  try {
    return localStorage.getItem(k);
  } catch {
    return null;
  }
};
const write = (k: string, v: string) => {
  try {
    localStorage.setItem(k, v);
  } catch {
    /* storage unavailable: the choice lasts until the app closes */
  }
};

function initialMode(): MusicMode {
  const m = read(MODE_KEY);
  if (m === 'builtin' || m === 'mine' || m === 'off') return m;
  return read(OLD_KEY) === 'off' ? 'off' : 'builtin';
}

let S: PlayerState = {
  mode: initialMode(),
  playing: false,
  volume: Math.max(0, Math.min(1, Number(read(VOL_KEY) ?? 0.7) || 0)),
  tracks: [],
  index: 0,
  error: null,
};
const subs = new Set<() => void>();
const set = (p: Partial<PlayerState>) => {
  S = { ...S, ...p };
  subs.forEach((f) => f());
};

// ---------------------------------------------------------------- IndexedDB

const DB = 'sidesave-music';
const STORE = 'tracks';

function db(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const r = indexedDB.open(DB, 1);
    r.onupgradeneeded = () => r.result.createObjectStore(STORE, { keyPath: 'id' });
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error);
  });
}

async function tx<T>(mode: IDBTransactionMode, run: (s: IDBObjectStore) => IDBRequest<T> | void): Promise<T | undefined> {
  const d = await db();
  return new Promise((resolve, reject) => {
    const t = d.transaction(STORE, mode);
    const req = run(t.objectStore(STORE));
    t.oncomplete = () => resolve(req ? req.result : undefined);
    t.onerror = () => reject(t.error);
    t.onabort = () => reject(t.error);
  });
}

async function loadTracks() {
  try {
    const all = ((await tx<Stored[]>('readonly', (s) => s.getAll())) ?? []).sort((a, b) => a.added - b.added);
    set({ tracks: all.map(({ blob: _, ...t }) => t), index: Math.min(S.index, Math.max(0, all.length - 1)) });
  } catch {
    set({ tracks: [], error: 'Your music files couldn’t be read on this PC.' });
  }
}

const isAudio = (f: File) => f.type.startsWith('audio/') || /\.(mp3|m4a|aac|ogg|oga|opus|wav|flac|webm)$/i.test(f.name);
const cleanName = (n: string) => n.replace(/\.[a-z0-9]{2,5}$/i, '').replace(/[_]+/g, ' ').trim() || n;

// ---------------------------------------------------------------- playback

const audio = typeof Audio !== 'undefined' ? new Audio() : null;
let url: string | null = null;
let loadedId: string | null = null;

if (audio) {
  audio.preload = 'auto';
  audio.addEventListener('ended', () => void next());
  audio.addEventListener('pause', () => S.mode === 'mine' && !audio.ended && set({ playing: false }));
  audio.addEventListener('play', () => S.mode === 'mine' && set({ playing: true }));
  audio.addEventListener('error', () => S.mode === 'mine' && loadedId && set({ error: 'That file couldn’t be played. Try another one.', playing: false }));
}

async function loadMine(i: number) {
  if (!audio) return false;
  const t = S.tracks[i];
  if (!t) return false;
  if (loadedId === t.id) return true;
  const rec = await tx<Stored>('readonly', (s) => s.get(t.id));
  if (!rec) return false;
  if (url) URL.revokeObjectURL(url);
  url = URL.createObjectURL(rec.blob);
  audio.src = url;
  loadedId = t.id;
  return true;
}

/** Browsers start sound only after a click; if a start is refused, try again on the next click anywhere. */
function onGesture(run: () => void) {
  window.addEventListener('pointerdown', () => run(), { once: true });
}

async function playMine() {
  if (!audio) return;
  if (!S.tracks.length) {
    set({ playing: false, error: null });
    return;
  }
  if (!(await loadMine(S.index))) return set({ playing: false, error: 'That file is no longer on this PC. Remove it and add it again.' });
  audio.volume = S.volume;
  set({ playing: true, error: null });
  try {
    await audio.play();
  } catch {
    set({ playing: false });
    onGesture(() => S.mode === 'mine' && void playMine());
  }
}

async function playBuiltin() {
  music.setVolume(S.volume);
  set({ playing: true, error: null });
  try {
    await music.start();
  } catch {
    /* refused until a click */
  }
  if (!music.playing) {
    set({ playing: false });
    onGesture(() => S.mode === 'builtin' && void playBuiltin());
  }
}

function stopAll() {
  music.stop();
  audio?.pause();
}

export async function play() {
  if (S.mode === 'builtin') return playBuiltin();
  if (S.mode === 'mine') return playMine();
}

export function pause() {
  stopAll();
  set({ playing: false });
}

export const toggle = () => (S.playing ? pause() : void play());

export async function next() {
  if (S.mode !== 'mine' || !S.tracks.length) return;
  set({ index: (S.index + 1) % S.tracks.length });
  loadedId = S.tracks.length === 1 ? null : loadedId;
  return playMine();
}

export function setMode(m: MusicMode) {
  if (m === S.mode) return;
  stopAll();
  write(MODE_KEY, m);
  set({ mode: m, playing: false, error: null });
  if (m !== 'off') void play();
}

export function setVolume(v: number) {
  const vol = Math.max(0, Math.min(1, v));
  write(VOL_KEY, String(vol));
  set({ volume: vol });
  music.setVolume(vol);
  if (audio) audio.volume = vol;
}

/** Keep the picked files on this PC and switch to them. Files that aren't audio are skipped. */
export async function addFiles(files: FileList | File[]) {
  const list = Array.from(files).filter(isAudio);
  if (!list.length) {
    set({ error: 'Those aren’t music files. Pick MP3, M4A, OGG, WAV or FLAC files.' });
    return;
  }
  const first = S.tracks.length;
  try {
    for (const f of list) {
      const rec: Stored = { id: `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`, name: cleanName(f.name), type: f.type, size: f.size, added: Date.now(), blob: f };
      await tx('readwrite', (s) => s.put(rec));
    }
  } catch {
    set({ error: 'There isn’t room to keep those files on this PC.' });
  }
  await loadTracks();
  stopAll();
  write(MODE_KEY, 'mine');
  set({ mode: 'mine', index: Math.min(first, Math.max(0, S.tracks.length - 1)) });
  loadedId = null;
  void playMine();
}

export async function removeTrack(id: string) {
  const i = S.tracks.findIndex((t) => t.id === id);
  if (loadedId === id) {
    audio?.pause();
    audio?.removeAttribute('src');
    loadedId = null;
  }
  try {
    await tx('readwrite', (s) => s.delete(id));
  } catch {
    /* already gone */
  }
  await loadTracks();
  if (i >= 0 && i < S.index) set({ index: S.index - 1 });
  if (!S.tracks.length && S.mode === 'mine') set({ playing: false });
}

export async function playTrack(i: number) {
  if (S.mode !== 'mine') {
    stopAll();
    write(MODE_KEY, 'mine');
    set({ mode: 'mine' });
  }
  set({ index: i });
  return playMine();
}

let started = false;
/** Load the saved files and start whatever was chosen last time (called once, when the app opens). */
export function startPlayer() {
  if (started) return;
  started = true;
  void loadTracks().then(() => {
    if (S.mode !== 'off') void play();
  });
}

export function usePlayer(): PlayerState {
  return useSyncExternalStore(
    (f) => {
      subs.add(f);
      return () => subs.delete(f);
    },
    () => S,
  );
}

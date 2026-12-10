import { useSyncExternalStore } from 'react';
import { api, isDemo, type SgState } from './sg';

/**
 * Is GarlicSaves working? One answer for the whole app (the top bar's status light, the Copy and Send screens' waiting
 * line), from two sources:
 *  - a light check of our own: the engine's POST /api/network, which loads GarlicSaves' home page (no sign-in, no job,
 *    no key request), every 3 minutes with a random spread so thousands of copies of the app don't all ask at once;
 *  - what the engine has already seen GarlicSaves do (state.garlicHealth, state.keyService), which costs nothing.
 * One missed check isn't "down": it's checked again 20 s later and only two misses in a row say so.
 */

export type GarlicLevel = 'ok' | 'slow' | 'busy' | 'limited' | 'down' | 'checking' | 'unknown';
export type GarlicStatus = {
  level: GarlicLevel;
  /** Short word for the status light. */
  word: string;
  title: string;
  detail: string;
  /** When copying or sending would be refused or fail right now: the waiting line holds the player instead. */
  blocked: boolean;
  /** Seconds until GarlicSaves said it lets this sign-in in again (rate limit), when it said. */
  seconds: number | null;
  checkedAt: number | null;
  checking: boolean;
};

type Probe = { ok: boolean | null; at: number | null; fails: number; checking: boolean };

// Demo: ?demo&garlic=down|busy|limited|slow shows that state for the first 90 s, then GarlicSaves "comes back". The
// owner's demo panel sets one by hand (setDemoGarlic), kept until changed.
const LOADED = Date.now();
let demoPick: string | null | undefined; // undefined: the panel hasn't picked, so the address decides
const demoMode = () => {
  if (!isDemo()) return null;
  if (demoPick !== undefined) return demoPick;
  return Date.now() - LOADED < 90_000 ? new URLSearchParams(location.search).get('garlic') : null;
};
/** Demo only: make GarlicSaves look online (null), down, busy or limiting. */
/** The demo's GarlicSaves switch, for the pretend engine (fake.ts): 'down' fails a lock or a send. */
export const demoGarlicNow = () => demoMode();

export function setDemoGarlic(v: 'down' | 'busy' | 'limited' | null) {
  demoPick = v;
  set({ ok: true, at: Date.now(), fails: 0 });
}
const EVERY = () => (isDemo() ? 20_000 : 180_000 + Math.random() * 60_000);
const CONFIRM = 20_000; // a second look after one missed check, before saying "down"
const WHILE_DOWN = () => (isDemo() ? 10_000 : 60_000 + Math.random() * 30_000);

let probe: Probe = { ok: null, at: null, fails: 0, checking: false };
const subs = new Set<() => void>();
let timer: ReturnType<typeof setTimeout> | null = null;
let inflight: Promise<void> | null = null;

function set(p: Partial<Probe>) {
  probe = { ...probe, ...p };
  subs.forEach((f) => f());
}

function schedule(ms: number) {
  if (timer) clearTimeout(timer);
  timer = subs.size ? setTimeout(() => void checkGarlic(), ms) : null;
}

/** Check GarlicSaves now (the status light's click, the waiting line's turn). Resolves when the answer is in. */
export function checkGarlic(): Promise<void> {
  if (inflight) return inflight;
  inflight = (async () => {
    set({ checking: true });
    let ok: boolean | null;
    try {
      const r = await api<{ ok?: boolean; network?: { ok: boolean } | null }>('/api/network', {});
      ok = r?.ok ?? r?.network?.ok ?? null;
    } catch {
      ok = null; // the engine didn't answer: that says nothing about GarlicSaves
    }
    if (ok === null) {
      set({ checking: false });
      schedule(CONFIRM);
      return;
    }
    const fails = ok ? 0 : probe.fails + 1;
    set({ ok, at: Date.now(), fails, checking: false });
    schedule(ok ? EVERY() : fails === 1 ? CONFIRM : WHILE_DOWN());
  })().finally(() => {
    inflight = null;
  });
  return inflight;
}

function subscribe(f: () => void) {
  subs.add(f);
  if (subs.size === 1) {
    if (probe.at == null || Date.now() - probe.at > 150_000) schedule(1500 + Math.random() * 3000);
    else schedule(EVERY());
  }
  return () => {
    subs.delete(f);
    if (!subs.size && timer) {
      clearTimeout(timer);
      timer = null;
    }
  };
}

const snapshot = () => probe;

/** GarlicSaves' status, from the shared check and the engine's state. */
export function useGarlicStatus(state: SgState | null, offline: boolean): GarlicStatus {
  const p = useSyncExternalStore(subscribe, snapshot);
  useSyncExternalStore(everyMinute, thisMinute); // re-render once a minute so "checked 2 min ago" stays true
  return deriveStatus(p, state, offline);
}

const everyMinute = (f: () => void) => {
  const t = setInterval(f, 30_000);
  return () => clearInterval(t);
};
const thisMinute = () => Math.floor(Date.now() / 60_000);

export function deriveStatus(p: Probe, state: SgState | null, offline: boolean): GarlicStatus {
  const base = { checkedAt: p.at, checking: p.checking, seconds: null as number | null };
  const forced = demoMode();
  const health = state?.garlicHealth ?? null;
  const keys = state?.keyService ?? null;

  if (offline || !state)
    return { ...base, level: 'unknown', word: 'Unknown', blocked: false, title: 'Can’t check GarlicSaves', detail: 'The app’s save engine isn’t running, so GarlicSaves can’t be checked right now.' };

  if (forced === 'down' || p.fails >= 2)
    return {
      ...base,
      level: 'down',
      word: 'Down',
      blocked: true,
      title: 'GarlicSaves is down',
      detail: 'GarlicSaves isn’t answering. That’s on their side, not your PC, network or PS5. Copying and sending wait until it’s back; the app keeps checking by itself.',
    };

  if (forced === 'limited' || health?.state === 'limited' || keys?.why === 'limited') {
    const secs = keys?.why === 'limited' && keys.seconds ? keys.seconds : health?.minutes ? health.minutes * 60 : forced ? 90 : null;
    const left = secs ? (secs >= 90 ? `about ${Math.ceil(secs / 60)} minutes` : `${Math.ceil(secs)} seconds`) : 'a few minutes';
    return {
      ...base,
      seconds: secs,
      level: 'limited',
      word: 'Limited',
      blocked: true,
      title: 'GarlicSaves asked us to slow down',
      detail: `GarlicSaves is limiting requests from your sign-in for ${left}. Anything sent before then would be refused, so the app waits for you.`,
    };
  }

  // keyService says no for a short, known while (busy: 3 min after keys didn't come; paused: 30 s): hold the line.
  const keysBusy = keys?.ready === false && (keys.why === 'busy' || keys.why === 'paused');
  // A busy observation counts for 15 min in the engine; past 5 min it's only a "was slow".
  const recentBusy = health?.state === 'busy' && (health.minutes ?? 0) <= 5;
  if (forced === 'busy' || keysBusy || recentBusy)
    return {
      ...base,
      seconds: keysBusy && keys?.seconds ? keys.seconds : null,
      level: 'busy',
      word: 'Busy',
      blocked: forced === 'busy' || keysBusy,
      title: 'GarlicSaves is busy',
      detail: keysBusy || forced === 'busy'
        ? 'Lots of people are using GarlicSaves right now. The app holds your turn for a moment, so you don’t get stuck halfway.'
        : 'GarlicSaves was slow to answer a few minutes ago. It still works, but your save may wait in their queue for a bit.',
    };

  if (forced === 'slow' || health?.state === 'slow' || health?.state === 'busy')
    return { ...base, level: 'slow', word: 'Slow', blocked: false, title: 'GarlicSaves is slow', detail: 'GarlicSaves works, just slower than usual. Your save may wait a little in their queue.' };

  if (p.ok)
    return { ...base, level: 'ok', word: 'Online', blocked: false, title: 'GarlicSaves is online', detail: 'Working normally.' };

  if (p.fails === 1)
    return { ...base, level: 'checking', word: 'Checking', blocked: false, title: 'Checking GarlicSaves…', detail: 'GarlicSaves didn’t answer once. Checking again to make sure.' };

  return { ...base, level: 'checking', word: 'Checking', blocked: false, title: 'Checking GarlicSaves…', detail: 'Seeing whether GarlicSaves is answering.' };
}

export function agoText(at: number | null): string {
  if (!at) return 'Not checked yet';
  const s = Math.round((Date.now() - at) / 1000);
  return s < 60 ? 'Checked just now' : `Checked ${Math.round(s / 60)} min ago`;
}

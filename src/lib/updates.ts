/**
 * The desktop app's update status (electron/main.cjs, startUpdater), shared by the sidebar's version line and the
 * update card. In the demo, window.__demoUpdate(status) plays one through by hand.
 */
import { useEffect, useState } from 'react';
import { isDemo } from './sg';

export type UpdateStatus = {
  /** failed: a newer version exists but couldn't download or install (see reason); installing: Windows is installing it. */
  state: 'idle' | 'checking' | 'latest' | 'downloading' | 'ready' | 'installing' | 'failed';
  version: string | null;
  percent?: number;
  /** Bytes per second while downloading. */
  speed?: number;
  /** The release's notes, as plain lines. */
  notes?: string[];
  /** ready: the last install of this version didn't happen (Windows permission declined, or antivirus). */
  retry?: boolean;
  /** failed: why, in plain words, and what kind (damaged, blocked, network, install, …). */
  reason?: string;
  kind?: string;
  /** failed after an install: the downloaded installer is still there to run by hand. */
  canRun?: boolean;
  /** The release page, for downloading the installer by hand. */
  manualUrl?: string;
  /** The desktop shell's system (process.platform) and, on Linux, how it's installed: 'appimage' or 'deb'. */
  platform?: string;
  package?: string;
};

/**
 * What installing an update asks of the player, in words for this system. Windows asks for permission (the app is
 * installed for all users); a Mac swaps the app in place; on Linux the AppImage replaces itself and the .deb asks for
 * the password. The demo and a shell that doesn't say keep the Windows words.
 */
export function installWords(u: UpdateStatus): { ready: string; retry: string; installing: string; helpReady: string; helpRetry: string } {
  if (u.platform === 'darwin' || (u.platform === 'linux' && u.package !== 'deb')) {
    return {
      ready: 'Restart to finish; the app opens again by itself. Your picks are kept.',
      retry: 'Last time it didn’t install. Restart to try again, or download it yourself.',
      installing: 'Installing. The app opens again by itself.',
      helpReady: 'Restart to install it; the app opens again by itself.',
      helpRetry: 'Last time it didn’t install. Restart to try again, or download it yourself.',
    };
  }
  if (u.platform === 'linux') {
    return {
      ready: 'Restart to finish. Linux asks for your password once; your picks are kept.',
      retry: 'Last time it didn’t install. Restart, and enter your password when Linux asks.',
      installing: 'Linux asks for your password to install it. The app opens again by itself.',
      helpReady: 'Restart to install it; Linux will ask for your password once.',
      helpRetry: 'Last time it didn’t install. When Linux asks for your password, enter it to install the update.',
    };
  }
  return {
    ready: 'Restart to finish. Windows asks for permission once; your picks are kept.',
    retry: 'Last time it didn’t install. Restart, and when Windows asks for permission, choose Yes.',
    installing: 'Windows asks for permission: choose Yes. The app opens again by itself.',
    helpReady: 'Restart to install it; Windows will ask for permission once.',
    helpRetry: 'Last time it didn’t install. When Windows asks “Do you want to allow this app to make changes?”, choose Yes.',
  };
}

const listeners = new Set<(s: UpdateStatus) => void>();
let current: UpdateStatus = { state: 'idle', version: null };
let wired = false;

function set(s: UpdateStatus) {
  current = s;
  listeners.forEach((l) => l(s));
}

function wire() {
  if (wired) return;
  wired = true;
  if (window.sidesave) window.sidesave.onUpdate(set);
  else if (isDemo()) (window as unknown as { __demoUpdate: (s: UpdateStatus) => void }).__demoUpdate = set;
}

export function useUpdate(): UpdateStatus {
  const [s, setS] = useState(current);
  useEffect(() => {
    wire();
    listeners.add(setS);
    setS(current);
    return () => {
      listeners.delete(setS);
    };
  }, []);
  return s;
}

/**
 * A short two-note chime, made on the spot (no sound file): soft sine tones with a quick fade, quiet enough not to
 * startle. `up` rises (found), else it settles (ready).
 */
export function chime(up = true) {
  try {
    const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const ctx = new Ctx();
    const notes = up ? [659.25, 987.77] : [783.99, 1174.66, 1567.98];
    notes.forEach((f, i) => {
      const t = ctx.currentTime + i * 0.11;
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.type = 'sine';
      o.frequency.value = f;
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(0.12, t + 0.015);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.55);
      o.connect(g).connect(ctx.destination);
      o.start(t);
      o.stop(t + 0.6);
    });
    setTimeout(() => void ctx.close(), 1200);
  } catch {
    /* no audio: the card still shows */
  }
}

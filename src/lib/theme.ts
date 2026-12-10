/**
 * Light, dark, or whatever the computer uses (0.5.1). The choice is a class on <html> (index.css: light is :root, dark
 * is .dark). public/theme-boot.js puts it there before the first paint, so the app never flashes the wrong colours;
 * this keeps it right afterwards: when the player picks another theme (the profile menu), and when the computer
 * switches between light and dark while "System" is picked.
 *
 * The choice is kept in this page's storage and, in the desktop app, by the shell too (theme.json), which opens the
 * window and its loading screen in the same theme and tells the page the choice before it loads (window.sidesave.themePref).
 */
import { useEffect, useState } from 'react';

export type ThemePref = 'system' | 'light' | 'dark';
export type Theme = 'light' | 'dark';

/** The same key public/theme-boot.js reads. */
const KEY = 'gta6u-theme-pref';
const listeners = new Set<() => void>();
const valid = (v: unknown): v is ThemePref => v === 'system' || v === 'light' || v === 'dark';

function storedPref(): ThemePref | null {
  try {
    const v = localStorage.getItem(KEY);
    return valid(v) ? v : null;
  } catch {
    return null;
  }
}

let pref: ThemePref = 'system';

const dark = () => window.matchMedia?.('(prefers-color-scheme: dark)');
const resolve = (p: ThemePref): Theme => (p === 'system' ? (dark()?.matches ? 'dark' : 'light') : p);

export const currentPref = (): ThemePref => pref;
export const currentTheme = (): Theme => resolve(pref);

function paint() {
  const t = resolve(pref);
  const root = document.documentElement;
  root.classList.toggle('dark', t === 'dark');
  root.style.colorScheme = t;
  listeners.forEach((l) => l());
}

/** Called once from main.tsx, before React renders. */
export function initTheme() {
  const shell = window.sidesave?.themePref;
  pref = valid(shell) ? shell : (storedPref() ?? 'system');
  paint();
  // "System": follow the computer when it switches (also when the desktop shell's own setting changes).
  dark()?.addEventListener('change', () => {
    if (pref === 'system') {
      fade();
      paint();
    }
  });
}

/** Colours fade over a moment instead of snapping (index.css .theme-fade). */
function fade() {
  const root = document.documentElement;
  root.classList.add('theme-fade');
  window.setTimeout(() => root.classList.remove('theme-fade'), 400);
}

export function setThemePref(p: ThemePref) {
  if (!valid(p) || p === pref) return;
  pref = p;
  try {
    localStorage.setItem(KEY, p);
  } catch {
    /* the desktop shell still remembers it */
  }
  // The shell remembers it for the next launch and follows it (window colour, the computer's own light/dark for the app).
  window.sidesave?.setTheme?.(p);
  fade();
  paint();
}

export function useTheme() {
  const [, bump] = useState(0);
  useEffect(() => {
    const f = () => bump((n) => n + 1);
    listeners.add(f);
    return () => {
      listeners.delete(f);
    };
  }, []);
  return { pref, theme: resolve(pref), setPref: setThemePref };
}

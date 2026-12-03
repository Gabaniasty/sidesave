/**
 * Light or dark, one click. The first launch follows Windows' own setting; once the player picks, that choice is
 * remembered. The theme is a class on <html> (index.css: light is :root, dark is .dark), set before the first paint.
 * The desktop shell is told too, so its window buttons match.
 */
import { useEffect, useState } from 'react';

export type Theme = 'light' | 'dark';
const KEY = 'gta6u-theme';
const listeners = new Set<(t: Theme) => void>();

function stored(): Theme | null {
  try {
    const v = localStorage.getItem(KEY);
    return v === 'light' || v === 'dark' ? v : null;
  } catch {
    return null;
  }
}

const system = (): Theme => (window.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');
export const currentTheme = (): Theme => stored() ?? system();

function paint(t: Theme) {
  document.documentElement.classList.toggle('dark', t === 'dark');
  document.documentElement.style.colorScheme = t;
  window.sidesave?.setTheme?.(t);
}

/** Called once from main.tsx, before React renders. */
export function initTheme() {
  paint(currentTheme());
  window.matchMedia?.('(prefers-color-scheme: dark)').addEventListener('change', () => {
    if (!stored()) {
      paint(system());
      listeners.forEach((l) => l(system()));
    }
  });
}

export function setTheme(t: Theme) {
  const root = document.documentElement;
  root.classList.add('theme-fade');
  paint(t);
  try {
    localStorage.setItem(KEY, t);
  } catch {
    /* not remembered: the next launch follows Windows */
  }
  listeners.forEach((l) => l(t));
  window.setTimeout(() => root.classList.remove('theme-fade'), 400);
}

export function useTheme() {
  const [theme, set] = useState<Theme>(currentTheme);
  useEffect(() => {
    listeners.add(set);
    return () => {
      listeners.delete(set);
    };
  }, []);
  return { theme, toggle: () => setTheme(theme === 'dark' ? 'light' : 'dark') };
}

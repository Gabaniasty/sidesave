/**
 * 0.5.0: the app is white only. A dark class left on <html> or a choice stored by an older version is ignored; the
 * desktop shell is told "light" so its window buttons match.
 */
export type Theme = 'light';

/** Called once from main.tsx, before React renders. */
export function initTheme() {
  document.documentElement.classList.remove('dark');
  document.documentElement.style.colorScheme = 'light';
  window.sidesave?.setTheme?.('light');
}

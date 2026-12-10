// Puts the player's theme on the page before anything is drawn, so the app never flashes white in dark mode (or dark
// in light mode). A file of its own, loaded first by index.html: the engine's Content-Security-Policy allows no inline
// script. The choice: the desktop shell's copy (window.sidesave.themePref, from theme.json), else this page's storage,
// else "system". src/lib/theme.ts takes over once the app has started.
(function () {
  var p = null;
  try {
    p = window.sidesave && window.sidesave.themePref;
  } catch (e) {}
  if (p !== 'system' && p !== 'light' && p !== 'dark') {
    try {
      p = localStorage.getItem('gta6u-theme-pref');
    } catch (e) {}
  }
  if (p !== 'light' && p !== 'dark') {
    p = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  }
  var root = document.documentElement;
  if (p === 'dark') root.classList.add('dark');
  else root.classList.remove('dark');
  root.style.colorScheme = p;
})();

/*
 * Sets the colour theme before first paint, so there is no flash of the wrong
 * theme. Loaded with a plain <script src> in index.html's <head>: production's
 * CSP has script-src 'self', so this cannot be inline.
 *
 * Mirrors resolveInitialTheme and applyTheme in src/theme/themes.ts (it cannot
 * import them); src/theme/themeInit.test.ts keeps the two in step.
 */
(function () {
  var root = document.documentElement;
  var saved = null;
  var prefersDark = false;
  try {
    saved = window.localStorage.getItem('theme');
  } catch {
    // Storage blocked: follow the device preference.
  }
  try {
    prefersDark =
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-color-scheme: dark)').matches;
  } catch {
    // No matchMedia: treat as light.
  }
  var theme;
  if (saved === 'frost' || saved === 'graphite' || saved === 'midnight') theme = saved;
  else if (saved === 'light') theme = 'frost';
  else if (saved === 'dark') theme = 'midnight';
  else theme = prefersDark ? 'midnight' : 'frost';
  root.setAttribute('data-theme', theme);
  if (theme === 'frost') root.classList.remove('dark');
  else root.classList.add('dark');
})();

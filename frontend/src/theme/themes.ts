// The three colour themes. Internal names (data-theme, tokens, the profile
// value) differ from the labels the learner sees: frost = Light,
// midnight = Dark, graphite = Ultra Dark.
//
// public/theme-init.js repeats resolveInitialTheme and applyTheme in plain JS
// so the theme is set before first paint; src/theme/themeInit.test.ts keeps
// the two in step. Change both together.

export type ThemeName = 'frost' | 'graphite' | 'midnight'
export type ThemeLabel = 'Light' | 'Dark' | 'Ultra Dark'

export const THEMES: readonly { id: ThemeName; label: ThemeLabel }[] = [
  { id: 'frost', label: 'Light' },
  { id: 'midnight', label: 'Dark' },
  { id: 'graphite', label: 'Ultra Dark' },
]

export const THEME_STORAGE_KEY = 'theme'

export function isThemeName(v: unknown): v is ThemeName {
  return v === 'frost' || v === 'graphite' || v === 'midnight'
}

/** Saved value wins; old 'light'/'dark' map over; otherwise follow the device. */
export function resolveInitialTheme(saved: string | null, prefersDark: boolean): ThemeName {
  if (isThemeName(saved)) return saved
  if (saved === 'light') return 'frost'
  if (saved === 'dark') return 'midnight'
  return prefersDark ? 'midnight' : 'frost'
}

export function readSavedTheme(): string | null {
  try {
    return window.localStorage.getItem(THEME_STORAGE_KEY)
  } catch {
    return null
  }
}

export function systemPrefersDark(): boolean {
  try {
    return typeof window.matchMedia === 'function' && window.matchMedia('(prefers-color-scheme: dark)').matches
  } catch {
    return false
  }
}

/**
 * Sets data-theme, and the `dark` class the forum still reads (graphite and
 * midnight). Saves the choice only when `persist` is true and `root` is the
 * document element, so a preview on another element, or the provider's
 * initial apply of a device-derived theme, never writes storage.
 */
export function applyTheme(
  t: ThemeName,
  root: HTMLElement = document.documentElement,
  persist = true,
): void {
  root.setAttribute('data-theme', t)
  root.classList.toggle('dark', t !== 'frost')
  if (!persist || root !== document.documentElement) return
  try {
    window.localStorage.setItem(THEME_STORAGE_KEY, t)
  } catch {
    // Storage blocked: the theme still applies for this page.
  }
}

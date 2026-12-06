import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import {
  applyTheme,
  readSavedTheme,
  resolveInitialTheme,
  systemPrefersDark,
  type ThemeName,
} from '../theme/themes'

export interface ThemeContextValue {
  theme: ThemeName
  setTheme: (t: ThemeName) => void
}

const ThemeContext = createContext<ThemeContextValue | null>(null)

// eslint-disable-next-line react-refresh/only-export-components -- the hook belongs with its provider
export function useTheme(): ThemeContextValue {
  const context = useContext(ThemeContext)
  if (!context) {
    throw new Error('useTheme must be used within a ThemeProvider')
  }
  return context
}

export function ThemeProvider({ children }: { children: ReactNode }) {
  // public/theme-init.js has already set data-theme from the same inputs.
  const [theme, setThemeState] = useState<ThemeName>(() =>
    resolveInitialTheme(readSavedTheme(), systemPrefersDark()),
  )

  // Keep <html> in step, but never save a theme the learner did not pick
  // (a device-derived one must keep following the device).
  useEffect(() => {
    applyTheme(theme, document.documentElement, false)
  }, [theme])

  // An explicit choice is saved, even when it equals the current theme.
  const setTheme = useCallback((t: ThemeName) => {
    applyTheme(t)
    setThemeState(t)
  }, [])

  const value = useMemo(() => ({ theme, setTheme }), [theme, setTheme])

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>
}

import { useEffect, useRef } from 'react'
import axios from 'axios'
import { useAuth } from '../contexts/AuthContext'
import { useTheme } from '../contexts/ThemeContext'
import { isThemeName, type ThemeName } from './themes'

/**
 * Keeps the theme in step with the signed-in learner's saved profile.
 * The profile wins when it holds a theme; a blank profile is filled from the
 * device's current theme; later picks are saved. Renders nothing.
 */
export default function ThemeProfileSync() {
  const { user, loading } = useAuth() as { user: { id?: number | string; theme?: string } | null; loading: boolean }
  const { theme, setTheme } = useTheme()
  // The user id we already reconciled, and the value the server holds for them.
  const syncedFor = useRef<number | string | null>(null)
  const serverTheme = useRef<ThemeName | null>(null)

  const userId = user?.id ?? null
  const profileTheme = user?.theme

  useEffect(() => {
    if (loading) return
    if (userId === null) {
      syncedFor.current = null
      serverTheme.current = null
      return
    }

    const save = (value: ThemeName) => {
      serverTheme.current = value
      // A failed save is silent and is not retried until the next pick; the local theme stays.
      axios.patch('/auth/theme/', { theme: value }).catch(() => {})
    }

    if (syncedFor.current !== userId) {
      syncedFor.current = userId
      if (isThemeName(profileTheme)) {
        serverTheme.current = profileTheme
        if (profileTheme !== theme) setTheme(profileTheme)
      } else if (profileTheme === '') {
        save(theme)
      }
      // Anything else (a user object without a theme) is "not loaded": leave both sides alone.
      return
    }

    if (theme !== serverTheme.current) save(theme)
  }, [loading, userId, profileTheme, theme, setTheme])

  return null
}

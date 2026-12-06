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
  // Saves are numbered so a slow, superseded one cannot change what we believe the server holds.
  const latestRequest = useRef(0)
  const inFlight = useRef<ThemeName | null>(null)

  const userId = user?.id ?? null
  const profileTheme = user?.theme

  useEffect(() => {
    if (loading) return
    if (userId === null) {
      syncedFor.current = null
      serverTheme.current = null
      inFlight.current = null
      latestRequest.current += 1
      return
    }

    const save = (value: ThemeName) => {
      const request = ++latestRequest.current
      inFlight.current = value
      // serverTheme moves only when the latest save succeeds. A failure is silent and leaves it as it
      // was, so the next pick is sent again; the local theme stays either way.
      axios
        .patch('/auth/theme/', { theme: value })
        .then(() => {
          if (request !== latestRequest.current) return
          serverTheme.current = value
          inFlight.current = null
        })
        .catch(() => {
          if (request === latestRequest.current) inFlight.current = null
        })
    }

    if (syncedFor.current !== userId) {
      // A user object without a theme is "not loaded": leave both sides alone and wait for the real one.
      if (profileTheme !== '' && !isThemeName(profileTheme)) return
      syncedFor.current = userId
      if (isThemeName(profileTheme)) {
        serverTheme.current = profileTheme
        if (profileTheme !== theme) setTheme(profileTheme)
      } else {
        save(theme)
      }
      return
    }

    if (theme !== serverTheme.current && theme !== inFlight.current) save(theme)
  }, [loading, userId, profileTheme, theme, setTheme])

  return null
}

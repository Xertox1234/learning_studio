import React, { createContext, useCallback, useContext, useState, useEffect } from 'react'
import axios from 'axios'
import { clearDraftsOnSignOut, refreshAccessToken } from '../forum/services/authService'
import { moveGuestPositionsToAccount } from '../components/step-player/lessonPosition'

const AuthContext = createContext()

export function useAuth() {
  const context = useContext(AuthContext)
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider')
  }
  return context
}

// Configure axios defaults - detect if we're in development
const API_BASE_URL = window.location.port === '3000' ? 'http://localhost:8000/api/v1' : '/api/v1'
axios.defaults.baseURL = API_BASE_URL
axios.defaults.headers.common['Content-Type'] = 'application/json'

// 🔒 SECURITY: Enable credentials for cookie-based authentication (CVE-2024-JWT-003)
// This ensures httpOnly cookies are sent with all requests
axios.defaults.withCredentials = true

// Get CSRF token from cookie for mutation requests
function getCsrfToken() {
  const name = 'csrftoken'
  const cookies = document.cookie.split(';')

  for (let cookie of cookies) {
    cookie = cookie.trim()
    if (cookie.startsWith(name + '=')) {
      return decodeURIComponent(cookie.substring(name.length + 1))
    }
  }
  return null
}

// Pages a signed-out visitor may stay on: the auth pages, the forum, and the
// pages App.jsx routes without ProtectedRoute (home, course catalogue, blog).
// Every page asks "who am I"; on these a 401 must not send the visitor to
// /login. Lessons and a course's welcome, under /courses/, are members-only
// and are left out.
export function isPublicPath(rawPathname) {
  // Django serves these pages with a trailing slash (/login/). Without this,
  // a signed-out visitor there was sent to /login, redirected back to
  // /login/, and reloaded forever.
  const pathname = rawPathname.length > 1 ? rawPathname.replace(/\/+$/, '') : rawPathname
  if (/^\/courses\/[^/]+\/(lessons(\/|$)|welcome$)/.test(pathname)) return false
  return (
    pathname === '/' ||
    pathname === '/login' ||
    pathname === '/register' ||
    pathname === '/forum' ||
    pathname.startsWith('/forum/') ||
    pathname === '/courses' ||
    pathname.startsWith('/courses/') ||
    pathname === '/privacy' ||
    pathname === '/terms' ||
    pathname === '/blog' ||
    pathname.startsWith('/blog/')
  )
}

// Add CSRF token to mutation requests (POST, PUT, PATCH, DELETE)
axios.interceptors.request.use(
  (config) => {
    // Add CSRF token for mutation requests
    if (['post', 'put', 'patch', 'delete'].includes(config.method?.toLowerCase())) {
      const csrfToken = getCsrfToken()
      if (csrfToken) {
        config.headers['X-CSRFToken'] = csrfToken
      }
    }
    return config
  },
  (error) => Promise.reject(error)
)

// Handle token refresh on 401 responses
axios.interceptors.response.use(
  (response) => response,
  async (error) => {
    const originalRequest = error.config

    // A 401 from the refresh call itself must not trigger another refresh,
    // or a rejected refresh cookie loops forever.
    const isRefreshCall = originalRequest?.url?.includes('/auth/refresh/')

    if (error.response?.status === 401 && originalRequest && !originalRequest._retry && !isRefreshCall) {
      originalRequest._retry = true

      // Try to refresh the token (reads from httpOnly cookie automatically)
      try {
        // Shared with the forum's own renewal: the server rotates refresh
        // tokens, so two refresh calls racing would make the second one fail.
        if (!(await refreshAccessToken())) throw new Error('Session refresh refused')

        // Token refreshed successfully (new token set in httpOnly cookie)
        // Retry the original request
        return axios(originalRequest)
      } catch (refreshError) {
        // Refresh failed, redirect to login. Not from pages a signed-out
        // visitor may use: the "who am I" check gets a 401 for every one of
        // them, so redirecting would lock guests out of the public forum
        // and reload the auth pages forever.
        if (!isPublicPath(window.location.pathname)) {
          window.location.href = '/login'
        }
      }
    }

    return Promise.reject(error)
  }
)

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)

  useEffect(() => {
    checkAuth()
  }, [])

  // Lesson positions saved while signed out move to the account on sign-in
  // (login, registration, or a reload that finds a session). Kept locally if
  // the request fails, and tried again next time.
  const userId = user?.id
  useEffect(() => {
    if (userId === undefined) return
    moveGuestPositionsToAccount().catch(() => {})
  }, [userId])

  const checkAuth = async () => {
    try {
      // 🔒 SECURITY: No need to check localStorage
      // Authentication cookies are sent automatically with withCredentials: true
      const response = await axios.get('/auth/user/')
      setUser(response.data.user || response.data)
    } catch (err) {
      // 🔒 SECURITY: Only log errors in development to avoid exposing internals
      if (import.meta.env.DEV) {
        console.error('Auth check failed:', err)
      }
      // Only log the error, don't crash the app
      setUser(null)
    } finally {
      setLoading(false)
    }
  }

  const login = async (email, password) => {
    try {
      setError(null)
      const response = await axios.post('/auth/login/', { email, password })
      const { user } = response.data

      // 🔒 SECURITY: No localStorage! Tokens are in httpOnly cookies
      // Cookies are set automatically by the server and sent with subsequent requests
      setUser(user)

      return { success: true }
    } catch (err) {
      const message = err.response?.data?.error || err.response?.data?.message || 'Login failed'
      setError(message)
      return { success: false, error: message }
    }
  }

  const register = async (userData) => {
    try {
      setError(null)
      const response = await axios.post('/auth/register/', userData)
      const { user } = response.data

      // 🔒 SECURITY: No localStorage! Tokens are in httpOnly cookies
      // Cookies are set automatically by the server and sent with subsequent requests
      setUser(user)

      return { success: true }
    } catch (err) {
      const message = err.response?.data?.error || err.response?.data?.message || 'Registration failed'
      setError(message)
      return { success: false, error: message }
    }
  }

  const logout = async () => {
    try {
      // Call logout endpoint to clear httpOnly cookies
      await axios.post('/auth/logout/')
    } catch (err) {
      // 🔒 SECURITY: Only log errors in development to avoid exposing internals
      if (import.meta.env.DEV) {
        console.error('Logout request failed:', err)
      }
      // Continue with client-side logout even if server logout fails
    } finally {
      // 🔒 SECURITY: No localStorage to clear!
      // Cookies are cleared by the server's logout endpoint
      setUser(null)
      // Forum drafts sit in sessionStorage per topic, not per user: drop them
      // so the next person to sign in on this device does not inherit them.
      clearDraftsOnSignOut()
    }
  }

  // Merge fields the server has just saved (a profile choice, say) into the
  // signed-in user, so pages read them without fetching the user again.
  const updateUser = useCallback((fields) => {
    setUser((current) => (current ? { ...current, ...fields } : current))
  }, [])

  const value = {
    user,
    loading,
    error,
    login,
    register,
    logout,
    checkAuth,
    updateUser,
    isAuthenticated: !!user,
  }

  return (
    <AuthContext.Provider value={value}>
      {children}
    </AuthContext.Provider>
  )
}

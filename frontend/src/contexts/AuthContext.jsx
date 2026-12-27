import React, { createContext, useCallback, useContext, useRef, useState, useEffect } from 'react'
import axios from 'axios'
import { toast } from 'react-hot-toast'
import { useQueryClient } from '@tanstack/react-query'
import { clearDraftsOnSignOut, refreshAccessToken, skipRenewalPause, wasRenewalRefused } from '../forum/services/authService'
import { moveGuestPositionsToAccount } from '../components/step-player/lessonPosition'
import { readCsrfToken } from '../utils/csrfCookie'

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
      const csrfToken = readCsrfToken()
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
    // One from sign-in means a wrong password, not an ended session: asking
    // again would count a second failed attempt towards the lockout.
    const isAuthCall = /\/auth\/(refresh|login)\//.test(originalRequest?.url ?? '')

    if (error.response?.status === 401 && originalRequest && !originalRequest._retry && !isAuthCall) {
      originalRequest._retry = true

      // Try to refresh the token (reads from httpOnly cookie automatically)
      try {
        // Shared with the forum's own renewal: the server rotates refresh
        // tokens, so two refresh calls racing would make the second one fail.
        if (!(await refreshAccessToken())) throw new Error('Session refresh refused')

        // Token refreshed successfully (new token set in httpOnly cookie)
        // Retry the original request
        return axios(originalRequest)
      } catch {
        // No answer to the refresh (offline, server fault): the session may
        // still be good, so this 401 does not mean signed out.
        if (!wasRenewalRefused()) {
          error.sessionUnknown = true
          return Promise.reject(error)
        }

        // Refresh refused, redirect to login. Not from pages a signed-out
        // visitor may use: the "who am I" check gets a 401 for every one of
        // them, so redirecting would lock guests out of the public forum
        // and reload the auth pages forever.
        if (!isPublicPath(window.location.pathname)) {
          const { pathname, search, hash } = window.location
          window.location.href = `/login?next=${encodeURIComponent(pathname + search + hash)}`
        } else if (!originalRequest.url?.includes('/auth/user/')) {
          // The page is open to anyone, and the refusal may have dropped a
          // spent sign-in that the server was refusing: ask again as a guest.
          return axios(originalRequest)
        }
      }
    }

    return Promise.reject(error)
  }
)

// Did the server say there is no session, as opposed to not answering?
const isSignedOutError = (err) => err.response?.status === 401 && !err.sessionUnknown

function signInErrorMessage(err) {
  if (!err.response) return 'We could not reach the server. Check your connection and try again.'
  const { error, message } = err.response.data ?? {}
  if (error || message) return error || message
  // The same words for an unknown account and a wrong password, so that the
  // page does not tell who has an account.
  if (err.response.status === 401) return 'That email or username and password do not match. Check both and try again.'
  return 'Something went wrong while signing you in. Please try again.'
}

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  // The last "who am I" check got no usable answer, so `user` may be out of date.
  const [authCheckFailed, setAuthCheckFailed] = useState(false)
  const queryClient = useQueryClient()

  // Counts identity checks and changes, so that a slow "who am I" answer
  // cannot undo a login or logout that happened after it was asked.
  const identityVersion = useRef(0)
  const knownUserId = useRef(null)
  const settleIdentity = (nextUser) => {
    identityVersion.current += 1
    // Nothing fetched for one user may be shown to the next, however the first one left.
    const nextUserId = nextUser?.id ?? null
    if (knownUserId.current !== null && knownUserId.current !== nextUserId) queryClient.clear()
    knownUserId.current = nextUserId
    setUser(nextUser)
    setAuthCheckFailed(false)
    setLoading(false)
  }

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

  // Never throws. Only the server's own "not signed in" signs the user out;
  // a network error or server fault leaves the user as they were.
  const checkAuth = async () => {
    const version = ++identityVersion.current
    skipRenewalPause()
    try {
      // 🔒 SECURITY: No need to check localStorage
      // Authentication cookies are sent automatically with withCredentials: true
      const response = await axios.get('/auth/user/')
      if (version !== identityVersion.current) return
      settleIdentity(response.data.user || response.data)
    } catch (err) {
      // 🔒 SECURITY: Only log errors in development to avoid exposing internals
      if (import.meta.env.DEV) {
        console.error('Auth check failed:', err)
      }
      if (version !== identityVersion.current) return
      if (isSignedOutError(err)) {
        settleIdentity(null)
      } else {
        setAuthCheckFailed(true)
        setLoading(false)
      }
    }
  }

  const login = async (email, password) => {
    try {
      setError(null)
      const response = await axios.post('/auth/login/', { email, password })
      const { user } = response.data

      // 🔒 SECURITY: No localStorage! Tokens are in httpOnly cookies
      // Cookies are set automatically by the server and sent with subsequent requests
      settleIdentity(user)

      return { success: true }
    } catch (err) {
      const message = signInErrorMessage(err)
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
      settleIdentity(user)

      return { success: true }
    } catch (err) {
      const message = err.response?.data?.error || err.response?.data?.message || 'Registration failed'
      setError(message)
      return { success: false, error: message }
    }
  }

  const logout = async () => {
    try {
      skipRenewalPause()
      // Call logout endpoint to clear httpOnly cookies
      await axios.post('/auth/logout/')
    } catch (err) {
      // 🔒 SECURITY: Only log errors in development to avoid exposing internals
      if (import.meta.env.DEV) {
        console.error('Logout request failed:', err)
      }
      // 🔒 SECURITY: the httpOnly cookies are still there, and only the server
      // can clear them. Showing "signed out" would leave the session open to
      // the next person on this device. A 401 is different: no session is left.
      if (!isSignedOutError(err)) {
        toast.error('Logging out failed, so you may still be signed in. Please try again.')
        return { success: false }
      }
    }

    // 🔒 SECURITY: No localStorage to clear!
    // Cookies are cleared by the server's logout endpoint
    settleIdentity(null)
    // Forum drafts sit in sessionStorage per topic, not per user: drop them
    // so the next person to sign in on this device does not inherit them.
    clearDraftsOnSignOut()
    return { success: true }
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
    authCheckFailed,
    updateUser,
    isAuthenticated: !!user,
  }

  return (
    <AuthContext.Provider value={value}>
      {children}
    </AuthContext.Provider>
  )
}

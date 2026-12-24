// API utility functions for consistent authentication handling
import { refreshAccessToken } from '../forum/services/authService'

/**
 * Get auth headers for API requests
 * Note: We use httpOnly cookies for JWT tokens (security best practice)
 * No need to manually set Authorization headers - cookies are sent automatically
 */
export const getAuthHeaders = () => {
  return {
    'Content-Type': 'application/json',
  }
}

/**
 * The CSRF token Django put in the readable `csrftoken` cookie.
 */
export const getCsrfToken = () => {
  for (const part of document.cookie.split(';')) {
    const cookie = part.trim()
    if (cookie.startsWith('csrftoken=')) {
      return decodeURIComponent(cookie.slice('csrftoken='.length))
    }
  }
  return null
}

/**
 * The header a write request must carry. The API refuses POST, PUT, PATCH
 * and DELETE from a cookie login without it. Spread it into `headers` of any
 * request that does not go through apiRequest.
 */
export const csrfHeader = () => {
  const token = getCsrfToken()
  return token ? { 'X-CSRFToken': token } : {}
}

/**
 * Get the correct API base URL depending on environment
 */
const getApiBaseUrl = () => {
  // Check if we're in development and need to proxy to Django
  if (window.location.port === '3000' || window.location.port === '3001' || window.location.port === '3002') {
    // React dev server - proxy to Django
    return 'http://localhost:8000'
  }
  // Served by Django - use relative URLs
  return ''
}

/**
 * Serialize axios-style `params` into the URL. fetch has no `params` init
 * option, so spreading it through would silently drop it. Like axios,
 * undefined and null values are skipped; an empty string is still sent.
 */
const withParams = (url, params) => {
  if (!params) return url
  const query = new URLSearchParams()
  for (const [key, value] of Object.entries(params)) {
    if (value === undefined || value === null) continue
    if (Array.isArray(value)) {
      for (const item of value) {
        if (item !== undefined && item !== null) query.append(key, String(item))
      }
    } else {
      query.append(key, String(value))
    }
  }
  const serialized = query.toString()
  if (!serialized) return url
  const separator = url.includes('?') ? (url.endsWith('?') || url.endsWith('&') ? '' : '&') : '?'
  return `${url}${separator}${serialized}`
}

// Requests refused at the same moment share one renewal (single-flight).
let renewing = null
const renewOnce = () => {
  renewing ??= refreshAccessToken().finally(() => {
    renewing = null
  })
  return renewing
}

/**
 * Make authenticated API request with proper error handling
 * Uses httpOnly cookies for authentication (sent automatically with credentials: 'include')
 *
 * On a 401 the access cookie may simply have expired (it lasts 15 minutes),
 * so renew it once and retry the request once. Auth endpoints themselves are
 * never renewed or retried, so a failed login or refresh cannot loop.
 */
export const apiRequest = async (url, options = {}) => {
  const { params, ...requestOptions } = options
  // Ensure URL is absolute with correct base
  const baseUrl = getApiBaseUrl()
  const fullUrl = withParams(url.startsWith('http') ? url : `${baseUrl}${url}`, params)

  // Built per attempt so a retry reads a fresh CSRF token.
  const buildConfig = () => ({
    credentials: 'include', // Send httpOnly cookies with every request
    ...requestOptions,
    headers: {
      ...getAuthHeaders(),
      ...(['GET', 'HEAD', 'OPTIONS'].includes((requestOptions.method || 'GET').toUpperCase())
        ? {}
        : csrfHeader()),
      ...requestOptions.headers
    }
  })

  if (import.meta.env.DEV) {
    console.log('Making API request to:', fullUrl)
  }

  // Auth endpoints themselves are never renewed/retried (no login loop).
  // Match the API's auth prefix, not any '/auth/' substring: a course or
  // lesson slug can legitimately be "auth".
  const path = fullUrl.startsWith('http') ? new URL(fullUrl).pathname : fullUrl
  const isAuthEndpoint = path.includes('/api/v1/auth/')
  // A stream body can only be sent once; retrying would throw instead of
  // returning the original 401.
  const bodyReusable = !(
    typeof ReadableStream !== 'undefined' && requestOptions.body instanceof ReadableStream
  )

  try {
    let response = await fetch(fullUrl, buildConfig())

    if (response.status === 401 && !isAuthEndpoint && bodyReusable) {
      const renewed = await renewOnce().catch(() => false)
      if (renewed) {
        response = await fetch(fullUrl, buildConfig())
        if (response.status !== 401) return response
      }
    }

    if (response.status === 401) {
      console.warn('Authentication failed - user may need to log in')
    }

    return response
  } catch (error) {
    console.error('API Request failed:', error)
    throw error
  }
}

/**
 * Execute code with proper authentication
 */
export const executeCode = async (code, language = 'python') => {
  try {
    const response = await apiRequest('/api/v1/execute/', {
      method: 'POST',
      body: JSON.stringify({
        code,
        language
      })
    })
    
    if (response.ok) {
      // The API returns stdout and stderr; the editor components read
      // `output`. It also reports success for code that raised, with the
      // traceback in stderr.
      const result = await response.json()
      const stderr = result.stderr || ''
      return {
        ...result,
        output: result.output ?? [result.stdout, stderr].filter(Boolean).join('\n'),
        success: Boolean(result.success) && !stderr.includes('Traceback (most recent call last)')
      }
    } else {
      const errorText = await response.text()
      console.error('Code execution failed:', response.status, errorText)
      
      // The server refused or failed: say so. A made-up "Demo Mode" success
      // here told learners their code had run when it had not.
      let serverMessage = ''
      try {
        const body = JSON.parse(errorText)
        serverMessage = body.message || body.error || body.detail || ''
      } catch {
        // Not JSON; fall back to the messages below.
      }
      const error = response.status === 429
        ? 'You have run code too many times. Please wait a minute and try again.'
        : response.status === 401
          ? 'Please log in to run code.'
          : serverMessage || 'Your code could not be run. Please try again.'
      return {
        output: '',
        success: false,
        error,
        status: response.status
      }
    }
  } catch (error) {
    console.error('Code execution error:', error)
    
    // The request never reached the server.
    return {
      output: '',
      success: false,
      error: "Could not reach the server, so your code was not run. Please try again."
    }
  }
}

/**
 * Check if user is authenticated
 * Note: With httpOnly cookies, we can't check authentication from JavaScript
 * This function is deprecated - use AuthContext.isAuthenticated instead
 */
export const isAuthenticated = () => {
  console.warn('isAuthenticated() is deprecated - authentication is handled via httpOnly cookies')
  return false // Can't determine from JS - use server-side check
}

/**
 * Get current auth token
 * Note: With httpOnly cookies, tokens are not accessible from JavaScript
 * This function is deprecated - tokens are managed by the browser automatically
 */
export const getAuthToken = () => {
  console.warn('getAuthToken() is deprecated - tokens are in httpOnly cookies and not accessible from JavaScript')
  return null
}

/**
 * Try to get authentication from Django session
 * Note: With httpOnly cookies, authentication is automatic
 * This function is deprecated - cookies are sent automatically with credentials: 'include'
 */
export const getSessionAuth = async () => {
  console.warn('getSessionAuth() is deprecated - authentication is handled automatically via httpOnly cookies')
  return null
}

/**
 * Initialize authentication - try to get token from session if none exists
 * Note: With httpOnly cookies, authentication is automatic
 * This function is deprecated - cookies are sent automatically with every request
 */
export const initAuth = async () => {
  return null
}

/**
 * The error every `api` method throws for a refused request. Like axios, it
 * carries `response.data`: the parsed JSON body, or the raw text when the
 * body is not JSON.
 */
const responseError = async (response) => {
  let data
  try {
    const text = await response.text()
    try {
      data = JSON.parse(text)
    } catch {
      data = text
    }
  } catch {
    data = 'Unable to read response'
  }
  const error = new Error(`HTTP error! status: ${response.status}`)
  error.response = { status: response.status, statusText: response.statusText, data }
  return error
}

/**
 * Axios-like API object for React components
 */
export const api = {
  get: async (url, config = {}) => {
    const response = await apiRequest(url.startsWith('/api/v1/') ? url : `/api/v1${url}`, {
      method: 'GET',
      ...config
    })
    
    if (!response.ok) {
      throw await responseError(response)
    }
    
    return {
      data: await response.json(),
      status: response.status,
      statusText: response.statusText
    }
  },
  
  post: async (url, data, config = {}) => {
    const response = await apiRequest(url.startsWith('/api/v1/') ? url : `/api/v1${url}`, {
      method: 'POST',
      body: JSON.stringify(data),
      ...config
    })
    
    if (!response.ok) {
      throw await responseError(response)
    }
    
    return {
      data: await response.json(),
      status: response.status,
      statusText: response.statusText
    }
  },
  
  put: async (url, data, config = {}) => {
    const response = await apiRequest(url.startsWith('/api/v1/') ? url : `/api/v1${url}`, {
      method: 'PUT',
      body: JSON.stringify(data),
      ...config
    })
    
    if (!response.ok) {
      throw await responseError(response)
    }
    
    return {
      data: await response.json(),
      status: response.status,
      statusText: response.statusText
    }
  },
  
  delete: async (url, config = {}) => {
    const response = await apiRequest(url.startsWith('/api/v1/') ? url : `/api/v1${url}`, {
      method: 'DELETE',
      ...config
    })
    
    if (!response.ok) {
      throw await responseError(response)
    }
    
    return {
      data: response.status === 204 ? null : await response.json(),
      status: response.status,
      statusText: response.statusText
    }
  }
}
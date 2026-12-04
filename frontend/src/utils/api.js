// API utility functions for consistent authentication handling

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
 * Make authenticated API request with proper error handling
 * Uses httpOnly cookies for authentication (sent automatically with credentials: 'include')
 */
export const apiRequest = async (url, options = {}) => {
  // Ensure URL is absolute with correct base
  const baseUrl = getApiBaseUrl()
  const fullUrl = url.startsWith('http') ? url : `${baseUrl}${url}`

  const config = {
    credentials: 'include', // Send httpOnly cookies with every request
    ...options,
    headers: {
      ...getAuthHeaders(),
      ...(['GET', 'HEAD', 'OPTIONS'].includes((options.method || 'GET').toUpperCase())
        ? {}
        : csrfHeader()),
      ...options.headers
    }
  }

  if (import.meta.env.DEV) {
    console.log('Making API request to:', fullUrl)
  }

  try {
    const response = await fetch(fullUrl, config)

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
 * Submit exercise with proper authentication
 */
export const submitExercise = async (exerciseId, data) => {
  if (!exerciseId) {
    // No exercise to submit to (the /exercise-demo page without an id).
    // Nothing is sent or graded, so do not report a completion or a score.
    return {
      success: false,
      message: "This is a demo exercise, so nothing was submitted or saved.",
      demo_mode: true
    }
  }
  
  try {
    const response = await apiRequest(`/api/v1/exercises/${exerciseId}/submit/`, {
      method: 'POST',
      body: JSON.stringify(data)
    })
    
    if (response.ok) {
      return await response.json()
    } else {
      const errorText = await response.text()
      console.error('Exercise submission failed:', response.status, errorText)

      // The server refused or failed: say so. Reporting this as a success
      // told learners their work was graded when nothing had been saved.
      let serverMessage = ''
      try {
        const body = JSON.parse(errorText)
        serverMessage = body.error || body.detail || ''
      } catch {
        // Not JSON; fall back to the generic message.
      }
      return {
        success: false,
        message: serverMessage || 'Your submission could not be saved. Please try again.',
        score: 0,
        status: response.status
      }
    }
  } catch (error) {
    console.error('Exercise submission error:', error)
    
    // The request never reached the server.
    return {
      success: false,
      message: "Your submission could not be sent. It has not been saved; please try again.",
      score: 0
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
 * Axios-like API object for React components
 */
export const api = {
  get: async (url, config = {}) => {
    const response = await apiRequest(url.startsWith('/api/v1/') ? url : `/api/v1${url}`, {
      method: 'GET',
      ...config
    })
    
    if (!response.ok) {
      const error = new Error(`HTTP error! status: ${response.status}`)
      error.response = {
        status: response.status,
        statusText: response.statusText,
        data: await response.text().catch(() => 'Unable to read response')
      }
      throw error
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
      throw new Error(`HTTP error! status: ${response.status}`)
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
      throw new Error(`HTTP error! status: ${response.status}`)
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
      throw new Error(`HTTP error! status: ${response.status}`)
    }
    
    return {
      data: response.status === 204 ? null : await response.json(),
      status: response.status,
      statusText: response.statusText
    }
  }
}
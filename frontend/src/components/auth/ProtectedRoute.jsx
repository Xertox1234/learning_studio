import React, { useState } from 'react'
import { Navigate, useLocation } from 'react-router-dom'
import { useAuth } from '../../contexts/AuthContext'

const ProtectedRoute = ({ children }) => {
  const { isAuthenticated, loading, authCheckFailed, checkAuth } = useAuth()
  const [retrying, setRetrying] = useState(false)
  const location = useLocation()

  if (loading) {
    return (
      <div className="min-h-dvh flex items-center justify-center bg-canvas">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-accent"></div>
      </div>
    )
  }

  // The check got no answer, so the visitor may well be signed in: say so
  // instead of sending them to log in again.
  if (!isAuthenticated && authCheckFailed) {
    const retry = async () => {
      setRetrying(true)
      await checkAuth()
      setRetrying(false)
    }
    return (
      <main className="min-h-dvh flex flex-col items-center justify-center gap-4 bg-canvas px-6 text-center">
        <p role="alert" className="text-strong">
          We could not check whether you are signed in. Please try again.
        </p>
        <button
          type="button"
          onClick={retry}
          disabled={retrying}
          className="px-4 py-2 bg-go text-on-go rounded-lg hover:bg-go-hover transition-colors disabled:opacity-50"
        >
          {retrying ? 'Checking...' : 'Try again'}
        </button>
      </main>
    )
  }

  if (!isAuthenticated) {
    // Redirect to login page with return url
    return <Navigate to="/login" state={{ from: location }} replace />
  }

  return children
}

export default ProtectedRoute
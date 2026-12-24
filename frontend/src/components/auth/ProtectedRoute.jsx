import React, { useState } from 'react'
import { Link, Navigate, useLocation } from 'react-router-dom'
import { useAuth } from '../../contexts/AuthContext'

// `insideLayout`: the page around this one already has its <main>.
const ProtectedRoute = ({ children, insideLayout = false }) => {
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
    const Wrapper = insideLayout ? 'div' : 'main'
    const retry = async () => {
      if (retrying) return
      setRetrying(true)
      await checkAuth()
      setRetrying(false)
    }
    return (
      <Wrapper className="min-h-dvh flex flex-col items-center justify-center gap-4 bg-canvas px-6 text-center">
        <p role="alert" className="text-strong">
          {retrying
            ? 'Checking whether you are signed in...'
            : 'We could not check whether you are signed in. Please try again.'}
        </p>
        <button
          type="button"
          onClick={retry}
          // Not `disabled`, which would drop keyboard focus.
          aria-disabled={retrying}
          className="px-4 py-2 bg-go text-on-go rounded-lg hover:bg-go-hover transition-colors aria-disabled:opacity-50"
        >
          Try again
        </button>
        <Link to="/login" state={{ from: location }} className="text-accent underline underline-offset-4">
          Log in again
        </Link>
      </Wrapper>
    )
  }

  if (!isAuthenticated) {
    // Redirect to login page with return url
    return <Navigate to="/login" state={{ from: location }} replace />
  }

  return children
}

export default ProtectedRoute
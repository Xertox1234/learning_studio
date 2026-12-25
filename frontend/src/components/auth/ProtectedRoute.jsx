import React, { useEffect, useRef, useState } from 'react'
import { Link, Navigate, useLocation } from 'react-router-dom'
import { useAuth } from '../../contexts/AuthContext'

// Pressed alone these do nothing on the page; Control also silences a screen reader.
const MODIFIER_KEYS = ['Shift', 'Control', 'Alt', 'Meta', 'CapsLock']

// "Try again" goes away when it works, and keyboard focus with it: put it on the
// page's <main>. A page may have none yet (loading its code), or replace it when
// its data arrives, so watch until the visitor does something or focus is elsewhere.
// Focus that a page has placed itself is left alone. Returns a function that stops.
function keepFocusOnMain() {
  let main = null
  const place = () => {
    if (document.activeElement && document.activeElement !== document.body) return
    main = document.querySelector('main')
    if (!main) return
    if (!main.hasAttribute('tabindex')) {
      main.tabIndex = -1
      // As the site layout's own <main>: no focus ring around the whole page.
      main.style.outline = 'none'
    }
    main.focus({ preventScroll: true })
  }
  const observer = new MutationObserver(place)
  const stop = () => {
    observer.disconnect()
    document.removeEventListener('keydown', onKey, true)
    document.removeEventListener('pointerdown', stop, true)
    document.removeEventListener('focusin', onFocus)
  }
  const onKey = (event) => {
    if (!MODIFIER_KEYS.includes(event.key)) stop()
  }
  const onFocus = (event) => {
    if (event.target !== main) stop()
  }
  document.addEventListener('keydown', onKey, true)
  document.addEventListener('pointerdown', stop, true)
  document.addEventListener('focusin', onFocus)
  observer.observe(document.body, { childList: true, subtree: true })
  place()
  return stop
}

// `insideLayout`: the page around this one already has its <main>.
const ProtectedRoute = ({ children, insideLayout = false }) => {
  const { isAuthenticated, loading, authCheckFailed, checkAuth } = useAuth()
  const [retrying, setRetrying] = useState(false)
  const location = useLocation()
  const { pathname } = location

  // Set by "Try again" only, so an ordinary page load never moves focus.
  const openedByRetry = useRef(false)
  useEffect(() => {
    if (!isAuthenticated || !openedByRetry.current) return
    openedByRetry.current = false
    return keepFocusOnMain()
  }, [isAuthenticated, pathname])

  // "Try again" found the visitor signed out: the login page opens, and this guard
  // goes away with its button. So nothing here stops the watch; the visitor's
  // first key press or click does.
  const signedOut = !loading && !isAuthenticated && !authCheckFailed
  useEffect(() => {
    if (!signedOut || !openedByRetry.current) return
    openedByRetry.current = false
    keepFocusOnMain()
  }, [signedOut])

  if (loading) {
    return (
      <div className="min-h-dvh flex items-center justify-center bg-canvas">
        <div role="status" aria-label="Loading" className="animate-spin rounded-full h-12 w-12 border-b-2 border-accent"></div>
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
      openedByRetry.current = true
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
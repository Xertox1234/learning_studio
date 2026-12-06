import React, { useRef } from 'react'
import { Outlet } from 'react-router-dom'
import { useAuth } from '../../contexts/AuthContext'
import Navbar from './Navbar'
import Footer from './Footer'
import AuthDebug from './AuthDebug'

export default function Layout() {
  const mainContentRef = useRef(null)
  const { loading } = useAuth()

  const handleSkipToContent = (e) => {
    e.preventDefault()
    mainContentRef.current?.focus()
  }

  // Wait until we know who is signed in. Public pages render under this layout,
  // so without this a signed-in member briefly sees the signed-out navbar and
  // "Login to Enroll" buttons on every full page load.
  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background" role="status" aria-label="Loading">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600"></div>
      </div>
    )
  }

  return (
    <div className="min-h-screen flex flex-col bg-background">
      {/* Skip to main content link for keyboard users (WCAG 2.4.1) */}
      <a
        href="#main-content"
        className="skip-link"
        onClick={handleSkipToContent}
      >
        Skip to main content
      </a>

      <Navbar />

      <main
        id="main-content"
        ref={mainContentRef}
        tabIndex={-1}
        className="flex-1 outline-hidden"
      >
        <Outlet />
      </main>

      <Footer />
      {import.meta.env.DEV && <AuthDebug />}
    </div>
  )
}
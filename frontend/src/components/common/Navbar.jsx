import React, { useState, useRef, useEffect } from 'react'
import { Link, useLocation } from 'react-router-dom'
import ThemePicker from '../../theme/ThemePicker'
import { useAuth } from '../../contexts/AuthContext'
import { playgroundIsOn } from '../../utils/siteFeatures'
import {
  Code2,
  BookOpen,
  User,
  Menu,
  X,
  LogOut,
  LayoutDashboard,
  Target,
  Terminal,
  ChevronDown,
  FileText,
  MessagesSquare,
  CreditCard,
  Settings
} from 'lucide-react'
import clsx from 'clsx'

export default function Navbar() {
  const { user, logout } = useAuth()
  const location = useLocation()
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)
  const [userDropdownOpen, setUserDropdownOpen] = useState(false)
  const dropdownRef = useRef(null)
  // The landing page has one fixed look, so a theme picker there would seem
  // to do nothing. A signed-in member still has it in the user menu.
  const onLanding = location.pathname === '/'

  const navigation = [
    { name: 'Home', href: '/', icon: Code2 },
    { name: 'Courses', href: '/courses', icon: BookOpen },
    { name: 'Exercises', href: '/exercises', icon: Target },
    { name: 'Blog', href: '/blog', icon: FileText },
    { name: 'Forum', href: '/forum', icon: MessagesSquare },
    ...(playgroundIsOn() ? [{ name: 'Playground', href: '/projects', icon: Terminal }] : []),
  ]

  const userMenuItems = [
    { name: 'Dashboard', href: '/dashboard', icon: LayoutDashboard },
    { name: 'Account', href: '/account', icon: Settings },
    { name: 'Subscription', href: '/subscribe', icon: CreditCard },
  ]

  const isActive = (path) => {
    if (path === '/') return location.pathname === '/'
    return location.pathname === path || location.pathname.startsWith(path + '/')
  }

  // Close dropdown when clicking outside
  useEffect(() => {
    function handleClickOutside(event) {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target)) {
        setUserDropdownOpen(false)
      }
    }

    document.addEventListener('mousedown', handleClickOutside)
    return () => {
      document.removeEventListener('mousedown', handleClickOutside)
    }
  }, [])

  const handleLogout = () => {
    logout()
    setUserDropdownOpen(false)
  }

  return (
    <nav
      // On the landing page the bar is frosted glass over the hero, in the page's own (always dark) theme.
      data-theme={onLanding ? 'midnight' : undefined}
      className={clsx('border-b border-edge sticky top-0 z-50', onLanding ? 'nav-glass' : 'bg-panel')}
    >
      <div className="container-custom">
        <div className="flex h-16 items-center justify-between">
          {/* Logo */}
          <div className="flex items-center">
            <Link to="/" className="flex items-center space-x-2">
              <Code2 className="h-8 w-8 text-accent" />
              <span className="text-xl font-bold whitespace-nowrap text-head">Learning Studio</span>
            </Link>
          </div>

          {/* Desktop Navigation */}
          <div className="hidden xl:flex xl:items-center xl:space-x-1">
            {navigation.map((item) => {
              const Icon = item.icon
              return (
                <Link
                  key={item.name}
                  to={item.href}
                  className={clsx(
                    'flex items-center space-x-2 px-2.5 py-2 rounded-md text-sm font-medium whitespace-nowrap transition-colors',
                    isActive(item.href)
                      ? 'bg-wash-strong text-strong'
                      : 'text-default hover:bg-wash'
                  )}
                >
                  <Icon className="hidden h-4 w-4 2xl:inline-block" />
                  <span>{item.name}</span>
                </Link>
              )
            })}
          </div>

          {/* Right side */}
          <div className="flex items-center space-x-4">
            {/* Signed-out theme picker (desktop). Signed in, it lives in the user menu; the phone has it in the menu below. */}
            {!user && !onLanding && (
              <div data-testid="topbar-theme" className="hidden shrink-0 xl:block">
                <ThemePicker signedIn={false} compact />
              </div>
            )}

            {/* User menu */}
            {user ? (
              <div className="hidden xl:flex items-center space-x-4">
                <div className="relative" ref={dropdownRef}>
                  <button
                    data-testid="user-menu-button"
                    onClick={() => setUserDropdownOpen(!userDropdownOpen)}
                    className="flex items-center space-x-2 px-3 py-2 rounded-md text-sm font-medium hover:bg-wash transition-colors"
                  >
                    <User className="h-4 w-4" />
                    <span>{user.username}</span>
                    <ChevronDown className={clsx("h-4 w-4 transition-transform", userDropdownOpen && "rotate-180")} />
                  </button>
                  
                  {userDropdownOpen && (
                    <div data-testid="user-menu" className="absolute right-0 mt-2 w-64 bg-panel-raised border border-edge-strong rounded-md shadow-lg z-50 animate-slide-down">
                      <div className="py-1">
                        {userMenuItems.map((item) => {
                          const Icon = item.icon
                          return (
                            <Link
                              key={item.name}
                              to={item.href}
                              onClick={() => setUserDropdownOpen(false)}
                              className={clsx(
                                "flex items-center space-x-2 px-4 py-2 text-sm hover:bg-wash transition-colors",
                                isActive(item.href) && "bg-wash-strong"
                              )}
                            >
                              <Icon className="h-4 w-4" />
                              <span>{item.name}</span>
                            </Link>
                          )
                        })}
                        {/* The landing page has one fixed look, so a theme chosen there would show no change. */}
                        {!onLanding && (
                          <>
                            <hr className="my-1 border-edge" />
                            <div className="px-4 py-2">
                              <p aria-hidden="true" className="mb-1 text-xs font-medium uppercase tracking-wide text-muted">Theme</p>
                              <ThemePicker signedIn />
                            </div>
                          </>
                        )}
                        <hr className="my-1 border-edge" />
                        <button
                          onClick={handleLogout}
                          className="flex items-center space-x-2 w-full px-4 py-2 text-sm hover:bg-wash transition-colors text-left"
                        >
                          <LogOut className="h-4 w-4" />
                          <span>Logout</span>
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            ) : (
              <div className="hidden xl:flex items-center space-x-2">
                <Link
                  to="/login"
                  className="whitespace-nowrap px-4 py-2 rounded-md text-sm font-medium hover:bg-wash transition-colors"
                >
                  Login
                </Link>
                <Link
                  to="/register"
                  className="whitespace-nowrap px-4 py-2 rounded-md text-sm font-medium bg-go text-on-go hover:bg-go-hover transition-colors"
                >
                  Sign Up
                </Link>
              </div>
            )}

            {/* Mobile menu button */}
            <button
              type="button"
              onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
              aria-label={mobileMenuOpen ? 'Close menu' : 'Open menu'}
              aria-expanded={mobileMenuOpen}
              className="xl:hidden p-2 rounded-md hover:bg-wash transition-colors"
            >
              {mobileMenuOpen ? (
                <X className="h-6 w-6" />
              ) : (
                <Menu className="h-6 w-6" />
              )}
            </button>
          </div>
        </div>

        {/* Mobile menu */}
        {mobileMenuOpen && (
          <div className="xl:hidden py-4 space-y-2 animate-slide-down">
            {!onLanding && (
              <div className="px-4 pb-2">
                <ThemePicker signedIn={Boolean(user)} />
              </div>
            )}
            {navigation.map((item) => {
              const Icon = item.icon
              return (
                <Link
                  key={item.name}
                  to={item.href}
                  onClick={() => setMobileMenuOpen(false)}
                  className={clsx(
                    'flex items-center space-x-2 px-4 py-2 rounded-md text-sm font-medium transition-colors',
                    isActive(item.href)
                      ? 'bg-wash-strong text-strong'
                      : 'text-default hover:bg-wash'
                  )}
                >
                  <Icon className="h-4 w-4" />
                  <span>{item.name}</span>
                </Link>
              )
            })}
            
            {user ? (
              <>
                {userMenuItems.map((item) => {
                  const Icon = item.icon
                  return (
                    <Link
                      key={item.name}
                      to={item.href}
                      onClick={() => setMobileMenuOpen(false)}
                      className={clsx(
                        "flex items-center space-x-2 px-4 py-2 rounded-md text-sm font-medium transition-colors",
                        isActive(item.href)
                          ? "bg-go text-on-go"
                          : "text-default hover:bg-wash"
                      )}
                    >
                      <Icon className="h-4 w-4" />
                      <span>{item.name}</span>
                    </Link>
                  )
                })}
                <button
                  onClick={() => {
                    logout()
                    setMobileMenuOpen(false)
                  }}
                  className="flex items-center space-x-2 px-4 py-2 rounded-md text-sm font-medium hover:bg-wash transition-colors w-full text-left"
                >
                  <LogOut className="h-4 w-4" />
                  <span>Logout</span>
                </button>
              </>
            ) : (
              <>
                <Link
                  to="/login"
                  onClick={() => setMobileMenuOpen(false)}
                  className="block px-4 py-2 rounded-md text-sm font-medium hover:bg-wash transition-colors"
                >
                  Login
                </Link>
                <Link
                  to="/register"
                  onClick={() => setMobileMenuOpen(false)}
                  className="block px-4 py-2 rounded-md text-sm font-medium bg-go text-on-go hover:bg-go-hover transition-colors"
                >
                  Sign Up
                </Link>
              </>
            )}
          </div>
        )}
      </div>
    </nav>
  )
}
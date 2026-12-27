import React, { useState } from 'react'
import { useAuth } from '../contexts/AuthContext'
import AuthShell from './auth/AuthShell'
import { Link, Navigate, useNavigate, useLocation } from 'react-router-dom'
import { usePageTitle } from '../utils/usePageTitle'
import { afterSignIn } from '../utils/afterSignIn'

export default function LoginPage() {
  usePageTitle('Sign in')
  const [formData, setFormData] = useState({
    email: '',
    password: ''
  })
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  const { login, isAuthenticated } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  
  // Redirect to intended page after login
  const from = afterSignIn(location)

  const handleChange = (e) => {
    setFormData({
      ...formData,
      [e.target.name]: e.target.value
    })
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    setLoading(true)
    setError('')

    try {
      const result = await login(formData.email, formData.password)

      if (result.success) {
        navigate(from, { replace: true })
      } else {
        setError(result.error)
      }
    } catch (err) {
      setError('An unexpected error occurred')
    } finally {
      setLoading(false)
    }
  }

  // Demo credentials are a local development convenience only; production
  // builds must not ship them in the page.
  const isDev = import.meta.env.DEV

  const handleDemoLogin = () => {
    if (!isDev) return
    setFormData({
      email: 'test@pythonlearning.studio',
      password: 'testpass123'
    })
  }

  // Already signed in: there is nothing to do here.
  if (isAuthenticated) return <Navigate to={from} replace />

  return (
    <AuthShell
      title="Sign in to your account"
      sub={
        <>
          Or{' '}
          <Link to={`/register${location.search}`} state={location.state} className="auth__link">
            create a new account
          </Link>
        </>
      }
    >
      <form className="auth__form" onSubmit={handleSubmit}>
        {error && (
          <div className="auth__error" role="alert">
            {error}
          </div>
        )}

        <div className="auth__field">
          <label htmlFor="email" className="auth__label">
            Email or username
          </label>
          <input
            id="email"
            name="email"
            type="text"
            autoCapitalize="none"
            spellCheck={false}
            autoComplete="username"
            required
            value={formData.email}
            onChange={handleChange}
            className="auth__input"
          />
        </div>

        <div className="auth__field">
          <label htmlFor="password" className="auth__label">
            Password
          </label>
          <input
            id="password"
            name="password"
            type="password"
            autoComplete="current-password"
            required
            value={formData.password}
            onChange={handleChange}
            className="auth__input"
          />
        </div>

        <div className="auth__row">
          {isDev ? (
            <button type="button" onClick={handleDemoLogin} className="auth__text-btn">
              Use Demo Credentials
            </button>
          ) : null}
          {/* A page Django serves, so a plain link. */}
          <a href="/accounts/password/reset/" className="auth__link">
            Forgot your password?
          </a>
        </div>

        <button type="submit" disabled={loading} className="lp-btn lp-btn--go auth__submit">
          {loading ? 'Signing in...' : 'Sign in'}
        </button>
      </form>

      {isDev ? (
        <p className="auth__note">
          <strong>Demo Account Available</strong>
          Click "Use Demo Credentials" to populate the form with test account details.
          <br />
          Email: test@pythonlearning.studio | Password: testpass123
        </p>
      ) : null}
    </AuthShell>
  )
}

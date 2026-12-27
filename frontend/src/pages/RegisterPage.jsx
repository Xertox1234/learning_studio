import React, { useState } from 'react'
import { useAuth } from '../contexts/AuthContext'
import AuthShell from './auth/AuthShell'
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom'
import { usePageTitle } from '../utils/usePageTitle'
import { afterSignIn } from '../utils/afterSignIn'

export default function RegisterPage() {
  usePageTitle('Create your account')
  const [formData, setFormData] = useState({
    username: '',
    email: '',
    password: '',
    password2: '',
    first_name: '',
    last_name: ''
  })
  const [acceptedTerms, setAcceptedTerms] = useState(false)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  const { register, isAuthenticated } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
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

    // The server refuses a sign-up without this; say so before asking it.
    if (!acceptedTerms) {
      setError('Please accept the Terms of Service and Privacy Policy to create an account')
      setLoading(false)
      return
    }

    // Basic validation
    if (formData.password !== formData.password2) {
      setError('Passwords do not match')
      setLoading(false)
      return
    }

    if (formData.password.length < 8) {
      setError('Password must be at least 8 characters long')
      setLoading(false)
      return
    }

    try {
      const result = await register({
        username: formData.username,
        email: formData.email,
        password: formData.password,
        first_name: formData.first_name,
        last_name: formData.last_name,
        accepted_terms: acceptedTerms
      })
      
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

  // Already signed in: there is nothing to do here.
  if (isAuthenticated) return <Navigate to={from} replace />

  return (
    <AuthShell
      wide
      title="Create your account"
      sub={
        <>
          Or{' '}
          <Link to={`/login${location.search}`} state={location.state} className="auth__link">
            sign in to your existing account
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

        <div className="auth__pair">
          <div className="auth__field">
            <label htmlFor="first_name" className="auth__label">
              First name
            </label>
            <input
              id="first_name"
              name="first_name"
              type="text"
              autoComplete="given-name"
              required
              value={formData.first_name}
              onChange={handleChange}
              className="auth__input"
            />
          </div>

          <div className="auth__field">
            <label htmlFor="last_name" className="auth__label">
              Last name
            </label>
            <input
              id="last_name"
              name="last_name"
              type="text"
              autoComplete="family-name"
              required
              value={formData.last_name}
              onChange={handleChange}
              className="auth__input"
            />
          </div>
        </div>

        <div className="auth__field">
          <label htmlFor="username" className="auth__label">
            Username
          </label>
          <input
            id="username"
            name="username"
            type="text"
            autoComplete="username"
            required
            value={formData.username}
            onChange={handleChange}
            className="auth__input"
          />
        </div>

        <div className="auth__field">
          <label htmlFor="email" className="auth__label">
            Email address
          </label>
          <input
            id="email"
            name="email"
            type="email"
            autoComplete="email"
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
            autoComplete="new-password"
            required
            value={formData.password}
            onChange={handleChange}
            className="auth__input"
          />
        </div>

        <div className="auth__field">
          <label htmlFor="password2" className="auth__label">
            Confirm password
          </label>
          <input
            id="password2"
            name="password2"
            type="password"
            autoComplete="new-password"
            required
            value={formData.password2}
            onChange={handleChange}
            className="auth__input"
          />
        </div>

        <div className="auth__check">
          <input
            id="accepted_terms"
            name="accepted_terms"
            type="checkbox"
            checked={acceptedTerms}
            onChange={(e) => setAcceptedTerms(e.target.checked)}
          />
          <label htmlFor="accepted_terms">
            I agree to the{' '}
            <Link to="/terms" target="_blank" rel="noopener" className="auth__link">
              Terms of Service
            </Link>{' '}
            and the{' '}
            <Link to="/privacy" target="_blank" rel="noopener" className="auth__link">
              Privacy Policy
            </Link>
            .
          </label>
        </div>

        <button type="submit" disabled={loading} className="lp-btn lp-btn--go auth__submit">
          {loading ? 'Creating account...' : 'Create account'}
        </button>
      </form>
    </AuthShell>
  )
}

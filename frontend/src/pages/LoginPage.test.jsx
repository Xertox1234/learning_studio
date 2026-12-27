import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'
import LoginPage from './LoginPage'

const auth = { login: vi.fn(), isAuthenticated: false }
vi.mock('../contexts/AuthContext', () => ({ useAuth: () => auth }))

const renderPage = () =>
  render(
    <MemoryRouter>
      <LoginPage />
    </MemoryRouter>,
  )

describe('LoginPage demo sign-in', () => {
  afterEach(() => {
    cleanup()
    vi.unstubAllEnvs()
  })

  it('fills in the demo account in development', () => {
    vi.stubEnv('DEV', true)
    renderPage()
    expect(screen.getByText(/demo account available/i)).toBeTruthy()

    fireEvent.click(screen.getByRole('button', { name: /demo credentials/i }))
    expect(screen.getByLabelText(/email or username/i).value).toBe('test@pythonlearning.studio')
    expect(screen.getByLabelText(/password/i).value).toBe('testpass123')
  })

  it('shows no trace of the demo account in a production build', () => {
    vi.stubEnv('DEV', false)
    const { container } = renderPage()
    expect(screen.getByRole('button', { name: 'Sign in' })).toBeTruthy()
    expect(container.textContent).not.toMatch(/demo/i)
    expect(container.innerHTML).not.toMatch(/test@pythonlearning\.studio|testpass123/)
  })
})

describe('LoginPage', () => {
  const Address = () => {
    const { pathname, search } = useLocation()
    return <p>at {pathname + search}</p>
  }
  const open = (address) =>
    render(
      <MemoryRouter initialEntries={[address]}>
        <Routes>
          <Route path="/login" element={<LoginPage />} />
          <Route path="*" element={<Address />} />
        </Routes>
      </MemoryRouter>,
    )

  afterEach(() => {
    cleanup()
    auth.isAuthenticated = false
  })

  it('links to the password reset page', () => {
    open('/login')
    expect(screen.getByRole('link', { name: /forgot your password/i }).getAttribute('href')).toBe(
      '/accounts/password/reset/',
    )
  })

  it('takes a username as well as an email', () => {
    open('/login')
    const field = screen.getByLabelText(/email or username/i)
    fireEvent.change(field, { target: { value: 'ada' } })
    expect(field.checkValidity()).toBe(true)
  })

  it('goes back to the page that asked for a sign-in', async () => {
    auth.login.mockResolvedValue({ success: true })
    open('/login?next=%2Fexercises%3Fpage%3D2')
    fireEvent.submit(document.querySelector('form'))
    expect(await screen.findByText('at /exercises?page=2')).toBeTruthy()
  })

  it('sends someone already signed in onward', () => {
    auth.isAuthenticated = true
    open('/login')
    expect(screen.getByText('at /dashboard')).toBeTruthy()
  })
})

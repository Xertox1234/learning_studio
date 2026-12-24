import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import LoginPage from './LoginPage'

vi.mock('../contexts/AuthContext', () => ({ useAuth: () => ({ login: vi.fn() }) }))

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
    expect(screen.getByLabelText(/email address/i).value).toBe('test@pythonlearning.studio')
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

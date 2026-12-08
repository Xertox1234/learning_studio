import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import RegisterPage from './RegisterPage'

const register = vi.fn()
vi.mock('../contexts/AuthContext', () => ({ useAuth: () => ({ register }) }))

const fill = () => {
  fireEvent.change(screen.getByLabelText(/username/i), { target: { value: 'newbie' } })
  fireEvent.change(screen.getByLabelText(/email/i), { target: { value: 'newbie@example.com' } })
  for (const field of document.querySelectorAll('input[type="password"]')) {
    fireEvent.change(field, { target: { value: 'Str0ng-pass-123!' } })
  }
}

describe('RegisterPage consent', () => {
  beforeEach(() => {
    register.mockReset()
    register.mockResolvedValue({ success: true })
    render(
      <MemoryRouter>
        <RegisterPage />
      </MemoryRouter>,
    )
  })

  it('does not sign up until the terms are accepted', async () => {
    fill()
    fireEvent.submit(document.querySelector('form'))
    expect(await screen.findByText(/please accept the terms/i)).toBeTruthy()
    expect(register).not.toHaveBeenCalled()
  })

  it('sends accepted_terms: true once the box is ticked', async () => {
    fill()
    fireEvent.click(screen.getByRole('checkbox'))
    fireEvent.submit(document.querySelector('form'))
    await waitFor(() => expect(register).toHaveBeenCalledTimes(1))
    expect(register.mock.calls[0][0].accepted_terms).toBe(true)
  })

  it('links to both documents', () => {
    expect(screen.getByRole('link', { name: 'Terms of Service' }).getAttribute('href')).toBe('/terms')
    expect(screen.getByRole('link', { name: 'Privacy Policy' }).getAttribute('href')).toBe('/privacy')
  })
})

import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import Layout from './Layout'

vi.mock('../../contexts/AuthContext', () => ({
  useAuth: () => ({ user: { can_use_ai: false, username: 'a' }, loading: false, logout: vi.fn() }),
}))
vi.mock('./Navbar', () => ({ default: () => <header>nav</header> }))
vi.mock('./Footer', () => ({ default: () => <footer>foot</footer> }))

describe('Layout upgrade banner', () => {
  beforeEach(() => sessionStorage.clear())

  it('sits above <main>, and Dismiss moves focus to <main>', async () => {
    render(
      <MemoryRouter initialEntries={['/courses']}>
        <Routes><Route path="/" element={<Layout />}><Route path="courses" element={<p>page</p>} /></Route></Routes>
      </MemoryRouter>,
    )
    const banner = screen.getByRole('status')
    const main = screen.getByRole('main')
    expect(banner.compareDocumentPosition(main) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    await userEvent.click(screen.getByRole('button', { name: 'Dismiss' }))
    expect(document.activeElement).toBe(main)
  })
})

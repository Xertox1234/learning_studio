import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ThemeProvider } from '../../contexts/ThemeContext'
import Navbar from './Navbar'

let mockUser: { username: string } | null = null
vi.mock('../../contexts/AuthContext', () => ({
  useAuth: () => ({ user: mockUser, logout: vi.fn() }),
}))

function mount(path = '/courses') {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <ThemeProvider>
        <Navbar />
      </ThemeProvider>
    </MemoryRouter>,
  )
}

const topBar = () => document.querySelector('[data-testid="topbar-theme"]') as HTMLElement | null

describe('Navbar theme picker', () => {
  beforeEach(() => {
    mockUser = null
    localStorage.clear()
  })

  it('signed out: the compact picker sits in the top bar', () => {
    mount()
    const bar = topBar()
    expect(bar).not.toBeNull()
    expect(within(bar as HTMLElement).getAllByRole('radio')).toHaveLength(3)
  })

  it('signed out on the landing page: no picker, because that page has one fixed look', () => {
    mount('/')
    expect(topBar()).toBeNull()
    expect(screen.queryAllByRole('radio')).toHaveLength(0)
  })

  it('signed in: no picker in the top bar; it is in the user menu once opened', async () => {
    mockUser = { username: 'ada' }
    mount()
    expect(topBar()).toBeNull()
    expect(screen.queryAllByRole('radio')).toHaveLength(0)

    await userEvent.click(screen.getByRole('button', { name: /ada/i }))
    const menu = screen.getByTestId('user-menu')
    expect(within(menu).getByText('Theme', { selector: 'p' })).toBeTruthy()
    expect(within(menu).getAllByRole('radio')).toHaveLength(3)

    // Choosing a theme keeps the menu open, so focus is not lost.
    await userEvent.click(within(menu).getAllByRole('radio')[2])
    expect(screen.getByTestId('user-menu')).toBeTruthy()
  })

  it('user menu has Subscription linking to /subscribe', async () => {
    mockUser = { username: 'ada' }
    mount()
    await userEvent.click(screen.getByRole('button', { name: /ada/i }))
    const link = within(screen.getByTestId('user-menu')).getByRole('link', { name: 'Subscription' })
    expect(link.getAttribute('href')).toBe('/subscribe')
  })
})

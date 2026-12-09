import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { UPGRADE_NOTE } from '../step-player/tutorMode'
import UpgradeBanner from './UpgradeBanner'

const auth = vi.hoisted(() => ({ user: null as null | { can_use_ai?: boolean } }))
vi.mock('../../contexts/AuthContext', () => ({ useAuth: () => auth }))

function mount(path = '/courses', onDismiss?: () => void) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <UpgradeBanner onDismiss={onDismiss} />
    </MemoryRouter>,
  )
}

describe('UpgradeBanner', () => {
  beforeEach(() => {
    auth.user = { can_use_ai: false }
    sessionStorage.clear()
  })

  it('shows the note as a status for a learner whose AI help ended', () => {
    mount()
    expect(screen.getByRole('status').textContent).toContain(UPGRADE_NOTE)
    expect(screen.getByRole('button', { name: 'Dismiss' })).toBeTruthy()
  })

  it("sits in the site's own column, the one the header and the page use", () => {
    mount()
    expect(screen.getByRole('status').firstElementChild?.classList.contains('container-custom')).toBe(true)
  })

  it('banner links to /subscribe, before Dismiss', () => {
    mount()
    const link = screen.getByRole('link', { name: 'Subscribe' })
    expect(link.getAttribute('href')).toBe('/subscribe')
    expect(link.className).toContain('min-h-11')
    const dismiss = screen.getByRole('button', { name: 'Dismiss' })
    expect(link.compareDocumentPosition(dismiss) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  })

  it('has a 44px Dismiss target', () => {
    mount()
    expect(screen.getByRole('button', { name: 'Dismiss' }).className).toContain('min-h-11')
  })

  it('is hidden when the learner still has AI', () => {
    auth.user = { can_use_ai: true }
    mount()
    expect(screen.queryByRole('status')).toBeNull()
  })

  it('is hidden for a guest and when the flag is unknown', () => {
    auth.user = null
    const { unmount } = mount()
    expect(screen.queryByRole('status')).toBeNull()
    unmount()
    auth.user = {}
    mount()
    expect(screen.queryByRole('status')).toBeNull()
  })

  it.each(['/exercises/x', '/step-exercises/x'])('is hidden on %s', (path) => {
    mount(path)
    expect(screen.queryByRole('status')).toBeNull()
  })

  it('Dismiss hides it, remembers for the session and tells the layout', async () => {
    const onDismiss = vi.fn()
    const { unmount } = mount('/courses', onDismiss)
    await userEvent.click(screen.getByRole('button', { name: 'Dismiss' }))
    expect(screen.queryByRole('status')).toBeNull()
    expect(sessionStorage.getItem('upgrade-banner-dismissed')).toBe('1')
    expect(onDismiss).toHaveBeenCalledOnce()
    unmount()
    mount()
    expect(screen.queryByRole('status')).toBeNull()
  })
})

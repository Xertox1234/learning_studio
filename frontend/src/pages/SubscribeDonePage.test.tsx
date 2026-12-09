import { act, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import SubscribeDonePage from './SubscribeDonePage'

const billing = vi.hoisted(() => ({ confirmCheckout: vi.fn(), fetchStatus: vi.fn() }))
vi.mock('../services/billing', () => billing)
const checkAuth = vi.hoisted(() => vi.fn())
vi.mock('../contexts/AuthContext', () => ({ useAuth: () => ({ checkAuth }) }))

const SUCCESS = "You're subscribed. The AI tutor is back."
const PENDING = 'Your payment is still being confirmed. This page will update.'
const GAVE_UP =
  'Your payment is still being confirmed. It can take a few minutes. Check the Subscription page again soon.'

function renderAt(url: string) {
  render(<MemoryRouter initialEntries={[url]}><SubscribeDonePage /></MemoryRouter>)
}

describe('SubscribeDonePage', () => {
  beforeEach(() => {
    billing.confirmCheckout.mockReset()
    billing.fetchStatus.mockReset()
    checkAuth.mockReset()
  })
  afterEach(() => vi.useRealTimers())

  it('confirms the session and refreshes the user', async () => {
    billing.confirmCheckout.mockResolvedValue({ status: 'active', can_use_ai: true })
    renderAt('/subscribe/done?session_id=cs_1')
    expect(await screen.findByText(SUCCESS)).toBeTruthy()
    expect(billing.confirmCheckout).toHaveBeenCalledWith('cs_1')
    expect(checkAuth).toHaveBeenCalled()
    expect(screen.getByRole('link', { name: 'Go to your courses' }).getAttribute('href')).toBe('/courses')
  })

  it('missing session_id shows still-confirming copy', async () => {
    billing.fetchStatus.mockResolvedValue({ status: null })
    renderAt('/subscribe/done')
    expect(await screen.findByText(PENDING)).toBeTruthy()
    expect(billing.confirmCheckout).not.toHaveBeenCalled()
  })

  it('failed confirm shows still-confirming copy and polls status', async () => {
    vi.useFakeTimers()
    billing.confirmCheckout.mockRejectedValue(new Error('502'))
    billing.fetchStatus
      .mockResolvedValueOnce({ status: null })
      .mockResolvedValueOnce({ status: 'active' })
    renderAt('/subscribe/done?session_id=cs_1')
    await act(async () => { await vi.advanceTimersByTimeAsync(0) })
    expect(screen.getByText(PENDING)).toBeTruthy()
    await act(async () => { await vi.advanceTimersByTimeAsync(3000) })
    expect(screen.getByText(PENDING)).toBeTruthy()
    await act(async () => { await vi.advanceTimersByTimeAsync(3000) })
    expect(screen.getByText(SUCCESS)).toBeTruthy()
    expect(checkAuth).toHaveBeenCalled()
  })

  it('stops polling after 5 tries and points to the Subscription page', async () => {
    vi.useFakeTimers()
    billing.fetchStatus.mockResolvedValue({ status: null })
    renderAt('/subscribe/done')
    await act(async () => { await vi.advanceTimersByTimeAsync(4 * 3000) })
    expect(screen.getByText(PENDING)).toBeTruthy()
    await act(async () => { await vi.advanceTimersByTimeAsync(60000) })
    expect(billing.fetchStatus).toHaveBeenCalledTimes(5)
    expect(screen.queryByText(PENDING)).toBeNull()
    expect(screen.getByRole('status').textContent).toBe(GAVE_UP)
    expect(screen.getByRole('link', { name: 'Subscription page' }).getAttribute('href')).toBe('/subscribe')
    expect(document.querySelector('[class*="animate-spin"]')).toBeNull()
  })

  it('gives up the same way when the last poll fails', async () => {
    vi.useFakeTimers()
    billing.fetchStatus.mockRejectedValue(new Error('502'))
    renderAt('/subscribe/done')
    await act(async () => { await vi.advanceTimersByTimeAsync(60000) })
    expect(billing.fetchStatus).toHaveBeenCalledTimes(5)
    expect(screen.getByRole('status').textContent).toBe(GAVE_UP)
    expect(document.querySelector('[class*="animate-spin"]')).toBeNull()
  })
})

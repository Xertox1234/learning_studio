import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import SubscribePage from './SubscribePage'

const billing = vi.hoisted(() => ({
  fetchPlans: vi.fn(),
  fetchStatus: vi.fn(),
  startCheckout: vi.fn(),
  openPortal: vi.fn(),
}))
vi.mock('../services/billing', async (orig) => ({
  ...(await orig<typeof import('../services/billing')>()),
  ...billing,
}))

const plans = [
  { id: 'price_m', product_name: 'Monthly', unit_amount: 900, currency: 'gbp', interval: 'month', interval_count: 1 },
  { id: 'price_y', product_name: 'Yearly', unit_amount: 9000, currency: 'gbp', interval: 'year', interval_count: 1 },
]
const assign = vi.fn()

function renderPage() {
  render(<MemoryRouter><SubscribePage /></MemoryRouter>)
}

describe('SubscribePage', () => {
  beforeEach(() => {
    Object.values(billing).forEach((f) => f.mockReset())
    assign.mockReset()
    vi.stubGlobal('location', { ...window.location, assign })
    billing.fetchPlans.mockResolvedValue({ configured: true, plans })
    billing.fetchStatus.mockResolvedValue({ status: null })
  })
  afterEach(() => vi.unstubAllGlobals())

  it('shows not-open message when unconfigured', async () => {
    billing.fetchPlans.mockResolvedValue({ configured: false })
    billing.fetchStatus.mockResolvedValue({ configured: false })
    renderPage()
    expect(await screen.findByText('Subscriptions are not open yet.')).toBeTruthy()
  })

  it("lists a card per plan with Stripe's formatted price", async () => {
    renderPage()
    expect(await screen.findByText('Monthly')).toBeTruthy()
    expect(screen.getByText('Yearly')).toBeTruthy()
    expect(screen.getAllByRole('button', { name: 'Subscribe' })).toHaveLength(2)
    expect(screen.getByText(/per month/)).toBeTruthy()
    expect(screen.getByText(/per year/)).toBeTruthy()
  })

  it('Subscribe goes to the checkout URL', async () => {
    billing.startCheckout.mockResolvedValue('https://checkout.stripe.com/c/abc')
    renderPage()
    const buttons = await screen.findAllByRole('button', { name: 'Subscribe' })
    await userEvent.click(buttons[1])
    expect(billing.startCheckout).toHaveBeenCalledWith('price_y')
    await waitFor(() => expect(assign).toHaveBeenCalledWith('https://checkout.stripe.com/c/abc'))
  })

  it('shows renews-on and Manage billing when active', async () => {
    billing.fetchStatus.mockResolvedValue({
      status: 'active', current_period_end: '2027-01-15T12:00:00Z', cancel_at_period_end: false, price_id: 'price_m',
    })
    billing.openPortal.mockResolvedValue('https://billing.stripe.com/p/x')
    renderPage()
    expect(await screen.findByText(/Your subscription renews on .*2027/)).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Subscribe' })).toBeNull()
    await userEvent.click(screen.getByRole('button', { name: 'Manage billing' }))
    await waitFor(() => expect(assign).toHaveBeenCalledWith('https://billing.stripe.com/p/x'))
  })

  it('shows ends-on when cancel_at_period_end', async () => {
    billing.fetchStatus.mockResolvedValue({
      status: 'active', current_period_end: '2027-01-15T12:00:00Z', cancel_at_period_end: true, price_id: 'price_m',
    })
    renderPage()
    expect(await screen.findByText(/Your subscription ends on .*2027/)).toBeTruthy()
  })

  it('shows the renewal line next to the plans', async () => {
    renderPage()
    expect(
      await screen.findByText('Renews automatically. Cancel any time from Manage billing.'),
    ).toBeTruthy()
  })

  it('shows an error message when checkout fails', async () => {
    billing.startCheckout.mockRejectedValue(new Error('boom'))
    renderPage()
    const buttons = await screen.findAllByRole('button', { name: 'Subscribe' })
    await userEvent.click(buttons[0])
    expect((await screen.findByRole('alert')).textContent).toBe('Something went wrong. Try again.')
    expect(assign).not.toHaveBeenCalled()
  })
})

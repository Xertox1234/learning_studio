import { describe, expect, it } from 'vitest'
import { formatPrice, requireStripeUrl, type PricedPlan } from './billing'

const plan = (extra: Partial<PricedPlan>): PricedPlan => ({
  id: 'price_1', product_name: 'Learning Studio', unit_amount: 900, currency: 'gbp',
  interval: 'month', interval_count: 1, ...extra,
})

describe('formatPrice', () => {
  it('formats monthly GBP', () => {
    const text = formatPrice(plan({}), 'en-GB')
    expect(text).toContain('£')
    expect(text).toContain('per month')
  })

  it('formats yearly', () => {
    expect(formatPrice(plan({ interval: 'year' }), 'en-GB')).toContain('per year')
  })

  it('formats every N months', () => {
    expect(formatPrice(plan({ interval_count: 3 }), 'en-GB')).toContain('every 3 months')
  })

  it('scales by the currency minor unit (JPY has none)', () => {
    const text = formatPrice(plan({ unit_amount: 900, currency: 'jpy' }), 'en-GB')
    expect(text).toContain('900')
    expect(text).not.toContain('9.00')
    expect(text).toContain('per month')
  })

  it('scales GBP by 100', () => {
    expect(formatPrice(plan({ unit_amount: 900 }), 'en-GB')).toContain('£9.00')
  })
})

describe('requireStripeUrl', () => {
  it.each(['https://checkout.stripe.com/c/pay/cs_1#x', 'https://billing.stripe.com/p/session/1'])('accepts %s', (url) => {
    expect(requireStripeUrl(url)).toBe(url)
  })

  it.each([
    'http://checkout.stripe.com/c/1',
    'https://checkout.stripe.com.evil.example/c/1',
    'https://checkout.stripe.com@evil.example/c/1',
    'https://evil.example/?x=checkout.stripe.com',
    'javascript:alert(1)',
    '//checkout.stripe.com/c/1',
    '/subscribe',
    '',
  ])('refuses %s', (url) => {
    expect(() => requireStripeUrl(url)).toThrow()
  })
})

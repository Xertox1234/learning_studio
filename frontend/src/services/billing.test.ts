import { describe, expect, it } from 'vitest'
import { formatPrice, type Plan } from './billing'

const plan = (extra: Partial<Plan>): Plan => ({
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
})

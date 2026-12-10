import { describe, expect, it } from 'vitest'
import { LEGAL } from './content'

function text(doc: keyof typeof LEGAL): string {
  return JSON.stringify(LEGAL[doc])
}

describe('legal content', () => {
  it('names Stripe in the terms', () => {
    expect(text('terms')).toContain('Payments are processed by Stripe.')
  })

  it('names Stripe twice in the privacy notice', () => {
    const privacy = text('privacy')
    expect(privacy).toContain(
      'Stripe, our payment processor, receives your email address and your payment details when you subscribe. We never see or store your card number.',
    )
    expect(privacy).toContain(
      'If you delete your account, Stripe keeps its record of your past payments and invoices, as tax law requires.',
    )
  })
})

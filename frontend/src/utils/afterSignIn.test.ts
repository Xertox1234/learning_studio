import { describe, expect, it } from 'vitest'
import { afterSignIn } from './afterSignIn'

const next = (address: string) => afterSignIn({ state: null, search: `?next=${encodeURIComponent(address)}` })

describe('afterSignIn', () => {
  it('returns to the whole address of the page that asked', () => {
    const from = { pathname: '/courses/html/lessons/one', search: '?card=3', hash: '#top' }
    expect(afterSignIn({ state: { from }, search: '' })).toBe('/courses/html/lessons/one?card=3#top')
    expect(next('/exercises?page=2')).toBe('/exercises?page=2')
  })

  it.each([
    'https://evil.example/',
    '//evil.example/',
    '/\\evil.example/',
    '/\t/evil.example/',
    '/.//evil.example/',
    'javascript:alert(1)',
    'exercises',
    '',
  ])('does not leave the site for %j', (address) => {
    expect(next(address)).toBe('/dashboard')
  })

  it('goes to the dashboard rather than back to a sign-in page', () => {
    expect(next('/login?next=/x')).toBe('/dashboard')
    expect(next('/register/')).toBe('/dashboard')
    expect(afterSignIn({ state: null, search: '' })).toBe('/dashboard')
  })
})

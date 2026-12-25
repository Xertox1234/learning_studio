import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, fireEvent, render, screen } from '@testing-library/react'
import HeroLesson from './HeroLesson'

beforeAll(() => {
  const emptyRect = (): DOMRect => new DOMRect(0, 0, 0, 0)
  const emptyList = (): DOMRectList =>
    Object.assign([], { item: () => null }) as unknown as DOMRectList
  Range.prototype.getClientRects ??= emptyList
  Range.prototype.getBoundingClientRect ??= emptyRect
})

beforeEach(() => {
  // Reduced motion: Check gives its verdict at once, with no wait to step through.
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches: query === '(prefers-reduced-motion: reduce)',
    media: query,
    addEventListener: () => {},
    removeEventListener: () => {},
  }))
})

afterEach(() => {
  vi.unstubAllGlobals()
})

const button = (name: string | RegExp) => screen.getByRole('button', { name })
const tab = (name: string) => screen.getByRole('tab', { name })

describe('HeroLesson', () => {
  it('ignores single keys pressed elsewhere on the page', () => {
    render(<HeroLesson />)
    act(() => {
      fireEvent.keyDown(document.body, { key: 'h' })
      fireEvent.keyDown(window, { key: '2' })
    })
    expect(button(/^Hint/).textContent).toBe('Hint · 3 left')
    expect(document.querySelectorAll('.pz-token-used').length).toBe(0)
  })

  it('moves focus to the next sample\'s tab after Continue', () => {
    render(<HeroLesson />)
    fireEvent.click(button('Place -1'))
    fireEvent.click(button(/^Check/))
    const next = button(/^Continue/)
    next.focus()
    fireEvent.click(next)
    expect(tab('JavaScript').getAttribute('aria-selected')).toBe('true')
    expect(document.activeElement).toBe(tab('JavaScript'))
  })

  it('does not take focus when a tab is chosen with the pointer', () => {
    render(<HeroLesson />)
    fireEvent.click(tab('HTML'))
    expect(tab('HTML').getAttribute('aria-selected')).toBe('true')
    expect(document.activeElement).not.toBe(tab('JavaScript'))
  })

  it('keeps the plain, sealed preview for its HTML sample', () => {
    render(<HeroLesson />)
    fireEvent.click(tab('HTML'))
    expect(document.querySelector('iframe')!.getAttribute('sandbox')).toBe('')
    expect(document.querySelector('.pz-linked')).toBeNull()
  })
})

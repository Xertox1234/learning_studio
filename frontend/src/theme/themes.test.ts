import { afterEach, describe, expect, it } from 'vitest'
import { THEMES, applyTheme, isThemeName, resolveInitialTheme } from './themes'
import { RESOLVE_CASES } from './resolveCases'

describe('resolveInitialTheme', () => {
  it.each(RESOLVE_CASES)('(%j, prefersDark=%s) -> %s', (saved, prefersDark, expected) => {
    expect(resolveInitialTheme(saved, prefersDark)).toBe(expected)
  })
})

describe('isThemeName', () => {
  it('accepts the three internal names only', () => {
    expect(['frost', 'graphite', 'midnight'].every(isThemeName)).toBe(true)
    expect(['light', 'dark', 'blue', '', null, undefined, 3].some(isThemeName)).toBe(false)
  })
})

describe('applyTheme', () => {
  afterEach(() => {
    document.documentElement.removeAttribute('data-theme')
    document.documentElement.classList.remove('dark')
    localStorage.clear()
  })

  it('sets data-theme and localStorage', () => {
    applyTheme('graphite')
    const root = document.documentElement
    expect(root.getAttribute('data-theme')).toBe('graphite')
    expect(localStorage.theme).toBe('graphite')
  })

  it.each(['frost', 'graphite', 'midnight'] as const)(
    'never sets a dark class (%s): data-theme is the only theme hook',
    (theme) => {
      applyTheme(theme)
      expect(document.documentElement.classList.contains('dark')).toBe(false)
    },
  )

  it('switches back to frost', () => {
    applyTheme('graphite')
    applyTheme('frost')
    const root = document.documentElement
    expect(root.getAttribute('data-theme')).toBe('frost')
    expect(localStorage.theme).toBe('frost')
  })

  it('applies to a given root element without writing storage', () => {
    const el = document.createElement('div')
    applyTheme('midnight', el)
    expect(el.getAttribute('data-theme')).toBe('midnight')
    expect(localStorage.getItem('theme')).toBeNull()
  })

  it('does not write storage when persist is false', () => {
    applyTheme('graphite', document.documentElement, false)
    expect(document.documentElement.getAttribute('data-theme')).toBe('graphite')
    expect(localStorage.getItem('theme')).toBeNull()
  })
})

describe('THEMES', () => {
  it('lists Light, Dark, Ultra Dark in that order', () => {
    expect(THEMES.map((t) => t.label)).toEqual(['Light', 'Dark', 'Ultra Dark'])
    expect(THEMES.map((t) => t.id)).toEqual(['frost', 'midnight', 'graphite'])
    expect(THEMES[1].id).toBe('midnight')
  })
})

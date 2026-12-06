// public/theme-init.js runs before the app and cannot import TypeScript, so
// this test keeps it in step with resolveInitialTheme and applyTheme.
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { RESOLVE_CASES } from './resolveCases'

const SCRIPT = readFileSync(resolve(import.meta.dirname, '../../public/theme-init.js'), 'utf8')

function stubMatchMedia(prefersDark: boolean) {
  vi.stubGlobal(
    'matchMedia',
    vi.fn((query: string) => ({
      matches: query === '(prefers-color-scheme: dark)' ? prefersDark : false,
      media: query,
      addEventListener: () => {},
      removeEventListener: () => {},
    })),
  )
}

function runInit() {
  new Function(SCRIPT)()
}

describe('public/theme-init.js', () => {
  afterEach(() => {
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
    localStorage.clear()
    document.documentElement.removeAttribute('data-theme')
    document.documentElement.classList.remove('dark')
  })

  it.each(RESOLVE_CASES)('saved %j, prefersDark=%s -> %s', (saved, prefersDark, expected) => {
    stubMatchMedia(prefersDark)
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation((key: string) =>
      key === 'theme' ? saved : null,
    )
    document.documentElement.classList.add('dark') // must be removed for frost
    runInit()
    const root = document.documentElement
    expect(root.getAttribute('data-theme')).toBe(expected)
    expect(root.classList.contains('dark')).toBe(expected !== 'frost')
  })

  it('falls back to the device preference when localStorage throws', () => {
    stubMatchMedia(true)
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('SecurityError')
    })
    expect(runInit).not.toThrow()
    expect(document.documentElement.getAttribute('data-theme')).toBe('midnight')
    expect(document.documentElement.classList.contains('dark')).toBe(true)
  })

  it('uses frost when matchMedia is missing and nothing is saved', () => {
    vi.stubGlobal('matchMedia', undefined)
    runInit()
    expect(document.documentElement.getAttribute('data-theme')).toBe('frost')
    expect(document.documentElement.classList.contains('dark')).toBe(false)
  })
})

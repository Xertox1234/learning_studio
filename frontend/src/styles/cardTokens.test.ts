// The lesson card's own roles (Task 8 of the card restyle). Each must exist in
// every theme block of tokens.css; their contrast is checked in tokens.test.ts.
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'

const css = readFileSync(resolve(import.meta.dirname, 'tokens.css'), 'utf8').replace(
  /\/\*[\s\S]*?\*\//g,
  '',
)

function themeBlock(theme: string): string {
  for (const m of css.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    if (m[1].includes(`[data-theme="${theme}"]`)) return m[2]
  }
  throw new Error(`no ${theme} block in tokens.css`)
}

const CARD_TOKENS = ['--t-band-tint', '--t-shelf-shadow', '--t-line-wrong', '--t-rim']

describe('card tokens', () => {
  it.each(['frost', 'graphite', 'midnight'])('card tokens exist in every theme: %s', (theme) => {
    const block = themeBlock(theme)
    const missing = CARD_TOKENS.filter((name) => !new RegExp(`${name}\\s*:`).test(block))
    expect(missing).toEqual([])
  })
})

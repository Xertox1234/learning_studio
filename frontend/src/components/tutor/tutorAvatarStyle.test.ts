import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'

describe("the tutor's frame", () => {
  const css = readFileSync(resolve(__dirname, 'tutor-avatar.css'), 'utf8')

  it('puts no pool of light behind the tutor', () => {
    expect(css).not.toMatch(/gradient\(/)
    expect(css).not.toMatch(/--t-glow/)
  })

  it('gets none on the landing page either', () => {
    const landing = readFileSync(resolve(__dirname, '../../pages/home/landing.css'), 'utf8')
    const rule = landing.match(/\.lp-tutor__robot \.tutor-avatar \{[^}]*\}/)
    expect(rule).not.toBeNull()
    expect(rule?.[0]).not.toMatch(/background/)
  })
})

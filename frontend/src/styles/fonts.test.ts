import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'

const html = readFileSync(resolve(__dirname, '../../index.html'), 'utf8')
const css = readFileSync(resolve(__dirname, 'index.css'), 'utf8')

describe('app fonts', () => {
  it('loads the Blog board fonts and not Inter', () => {
    expect(html).toContain('family=Manrope:wght@500;600')
    expect(html).toContain('family=Instrument+Sans:wght@400;500;600')
    expect(html).toContain('family=JetBrains+Mono:wght@400;500')
    expect(html).toContain('display=swap')
    expect(html).not.toMatch(/family=Inter|Cascadia/)
  })

  it('defines the three theme fonts', () => {
    expect(css).toMatch(/--font-sans:\s*'Instrument Sans'/)
    expect(css).toMatch(/--font-heading:\s*Manrope/)
    expect(css).toMatch(/--font-mono:\s*'JetBrains Mono'/)
  })

  it('sets headings in the heading font', () => {
    expect(css).toMatch(/h1,\s*h2,\s*h3\s*\{\s*font-family:\s*var\(--font-heading\)/)
  })
})

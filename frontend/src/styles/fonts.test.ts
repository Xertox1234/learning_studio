import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'

const html = readFileSync(resolve(__dirname, '../../index.html'), 'utf8')
const css = readFileSync(resolve(__dirname, 'index.css'), 'utf8')

describe('app fonts', () => {
  it('loads the Blog board fonts and keeps Inter and Cascadia for the forum', () => {
    expect(html).toContain('family=Manrope:wght@500;600')
    expect(html).toContain('family=Instrument+Sans:wght@400;500;600')
    expect(html).toContain('family=JetBrains+Mono:wght@400;500')
    expect(html).toContain('display=swap')
    expect(html).toContain('family=Cascadia+Code')
  })

  it('defines the three theme fonts', () => {
    expect(css).toMatch(/--font-sans:\s*'Instrument Sans'/)
    expect(css).toMatch(/--font-heading:\s*Manrope/)
    expect(css).toMatch(/--font-mono:\s*'JetBrains Mono'/)
  })

  it('keeps Inter for the forum', () => {
    expect(html).toMatch(/family=Inter:wght@[^&]*600/)
  })

  it('pins the forum to its Inter and Cascadia stacks', () => {
    const forum = readFileSync(resolve(__dirname, '../forum/forum.css'), 'utf8')
    expect(forum).toMatch(/\.forum-root\s*\{[^}]*--font-sans:\s*Inter, system-ui, sans-serif;/)
    expect(forum).toMatch(/\.forum-root\s*\{[^}]*--font-mono:\s*'Cascadia Code', 'Fira Code', monospace;/)
  })

  it('sets headings in the heading font', () => {
    expect(css).toMatch(/:where\(h1, h2, h3\):not\(\.forum-root \*[^{]*\{\s*font-family:\s*var\(--font-heading\)/)
  })
})

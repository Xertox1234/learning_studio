import { describe, it, expect } from 'vitest'
import { spawnSync } from 'node:child_process'
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, dirname } from 'node:path'
import { findColourViolations } from './check-colours.mjs'

const reasons = (src, file = 'x.jsx') =>
  findColourViolations(src, file).map((v) => v.reason)
const cls = (c) => `<div className="${c}" />`

describe('findColourViolations: flagged', () => {
  const cases = [
    ['bg-gray-500', 'palette'],
    ['text-white', 'palette'],
    ['bg-black/50', 'palette'],
    ['hover:text-blue-600', 'palette'],
    ['border-t-red-500', 'palette'],
    ['ring-offset-white', 'palette'],
    ['bg-sky-500', 'palette'],
    ['bg-[#123456]', 'arbitrary'],
    ['text-[rgb(1,2,3)]', 'arbitrary'],
    ['text-primary', 'legacy-name'],
    ['text-muted-foreground', 'legacy-name'],
    ['bg-card', 'legacy-name'],
    ['text-foreground', 'legacy-name'],
    ['ring-secondary', 'legacy-name'],
    ['border-border', 'legacy-name'],
    ['bg-surface-2', 'forum-name'],
    ['text-ok', 'forum-name'],
    ['text-on-clay', 'forum-name'],
    ['border-line-2', 'forum-name'],
  ]
  it.each(cases)('flags %s as %s', (c, reason) => {
    expect(reasons(cls(c))).toContain(reason)
  })

  it('flags any dark: variant', () => {
    expect(reasons(cls('dark:bg-gray-800'))).toEqual(['dark-variant'])
    expect(reasons(cls('dark:bg-panel'))).toEqual(['dark-variant'])
  })

  it('flags a hex string in jsx', () => {
    expect(reasons("const c = '#10b981'")).toEqual(['literal'])
  })

  it('flags rgba and hsl in css', () => {
    expect(reasons('a { color: rgba(0,0,0,.5) }', 'x.css')).toEqual(['literal'])
    expect(reasons('a { color: hsl(198 93% 60%) }', 'x.css')).toEqual(['literal'])
  })

  it('reports 1-based line numbers and the match', () => {
    const v = findColourViolations('a\n<p className="x text-white" />', 'x.jsx')
    expect(v).toEqual([{ line: 2, match: 'text-white', reason: 'palette' }])
  })
})

describe('findColourViolations: allowed', () => {
  const ok = [
    'text-sm', 'text-center', 'border-2', 'ring-2', 'shadow-lg', 'bg-panel',
    'text-muted', 'text-success', 'border-edge', 'bg-go', 'text-on-go',
    'bg-accent', 'border', 'text-base', 'text-xs',
  ]
  it.each(ok)('allows %s', (c) => {
    expect(reasons(cls(c))).toEqual([])
  })

  it('allows var(--t-accent)', () => {
    expect(reasons('a { color: var(--t-accent) }', 'x.css')).toEqual([])
  })

  it('allows url fragments', () => {
    expect(reasons('<a href="#main">x</a>')).toEqual([])
    expect(reasons('<a href="#add">x</a>')).toEqual([])
  })

  it('ignores colours inside comments', () => {
    expect(reasons('// #ifdef text-white #fff')).toEqual([])
    expect(reasons('/* #fff bg-gray-500 */ a{}', 'x.css')).toEqual([])
    expect(reasons('/* #fff\n rgb(1,2,3) */\n<p className="bg-gray-500"/>')).toEqual(['palette'])
  })

  it('does not treat :// as a comment start', () => {
    expect(reasons('const u = "http://x"; const c = "#fff"')).toEqual(['literal'])
  })
})

describe('review fixes', () => {
  it('flags muted backgrounds and borders, not text', () => {
    expect(reasons(cls('text-muted'))).toEqual([])
    expect(reasons(cls('bg-muted'))).toEqual(['legacy-name'])
    expect(reasons(cls('border-muted'))).toEqual(['legacy-name'])
    expect(reasons(cls('border-t-muted'))).toEqual(['legacy-name'])
    expect(reasons(cls('border-s-muted'))).toEqual(['legacy-name'])
    expect(reasons(cls('border-e-gray-200'))).toEqual(['palette'])
  })
  it.each(['oklch(0.5 0.1 200)', 'oklab(0.5 0 0)', 'lab(50% 0 0)', 'lch(50% 0 0)', 'hwb(200 10% 10%)', 'color-mix(in srgb, red, blue)'])(
    'flags %s as literal',
    (c) => {
      expect(reasons(`a { color: ${c} }`, 'x.css')).toEqual(['literal'])
    },
  )
  it('exempts url(#id)', () => {
    expect(reasons('<path fill="url(#fade)" />')).toEqual([])
    expect(reasons("<path fill=\"url('#abc123')\" />")).toEqual([])
  })
})

describe('CLI', () => {
  const script = join(import.meta.dirname, 'check-colours.mjs')
  const run = (args, cwd) => spawnSync('node', [script, ...args], { cwd, encoding: 'utf8' })
  it('prints file:line findings and exits 1; exits 0 when clean', () => {
    const dir = mkdtempSync(join(tmpdir(), 'cc-'))
    writeFileSync(join(dir, 'a.jsx'), 'x\n<p className="text-white" />\n')
    writeFileSync(join(dir, 'b.jsx'), '<p className="text-sm" />\n')
    const bad = run([join(dir, 'a.jsx')], dir)
    expect(bad.status).toBe(1)
    expect(bad.stdout).toMatch(/a\.jsx:2: text-white \(palette\)/)
    expect(bad.stdout).toMatch(/1 colour violation/)
    expect(run([join(dir, 'b.jsx')], dir).status).toBe(0)
    rmSync(dir, { recursive: true })
  })
  it('exits 2 for a missing path, and skips the forum from the repo root', () => {
    const miss = run(['/nonexistent-xyz'], tmpdir())
    expect(miss.status).toBe(2)
    expect(miss.stderr).toMatch(/path not found/)
    const root = join(dirname(script), '..', '..')
    const out = run([], root)
    expect(out.stdout).not.toMatch(/src\/forum\//)
    expect(out.stdout).toMatch(/colour violation/)
  })
  it('skips tokens.test.ts and exits 0 over all of src', () => {
    const root = join(dirname(script), '..', '..')
    const out = run([], root)
    expect(out.stdout).not.toMatch(/tokens\.test\.ts/)
    expect(out.stdout).toMatch(/^0 colour violation/m)
    expect(out.status).toBe(0)
  })
})

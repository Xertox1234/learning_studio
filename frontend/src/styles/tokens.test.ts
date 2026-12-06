// Parses tokens.css and checks every theme against WCAG AA: text roles at
// 4.5:1, UI edges and focus at 3:1. Translucent colours are composited over
// the surface they sit on before measuring.
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'

const CSS = readFileSync(resolve(import.meta.dirname, 'tokens.css'), 'utf8').replace(
  /\/\*[\s\S]*?\*\//g,
  '',
)
const THEME_NAMES = ['frost', 'graphite', 'midnight'] as const
type Theme = (typeof THEME_NAMES)[number]

function parseBlocks(css: string): Record<Theme, Record<string, string>> {
  const out = {} as Record<Theme, Record<string, string>>
  for (const m of css.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    const theme = m[1].match(/\[data-theme="(\w+)"\]/)?.[1]
    if (!theme || !(THEME_NAMES as readonly string[]).includes(theme)) continue
    const vars: Record<string, string> = {}
    for (const d of m[2].matchAll(/--t-([\w-]+)\s*:\s*([^;]+);/g)) vars[d[1]] = d[2].trim()
    out[theme as Theme] = vars
  }
  return out
}

const TOKENS = parseBlocks(CSS)

type RGBA = [number, number, number, number]

function parse(value: string): RGBA {
  const v = value.trim().toLowerCase()
  if (v === 'transparent') return [0, 0, 0, 0]
  const hex = v.match(/^#([0-9a-f]{6})$/)
  if (hex) {
    const h = hex[1]
    return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16), 1]
  }
  const fn = v.match(/^rgba?\(([^)]+)\)$/)
  if (fn) {
    const [r, g, b, a = 1] = fn[1].split(/[\s,/]+/).filter(Boolean).map(Number)
    return [r, g, b, a]
  }
  throw new Error(`Cannot parse colour ${value}`)
}

function over(fg: RGBA, bg: RGBA): RGBA {
  const a = fg[3]
  return [0, 1, 2].map((i) => fg[i] * a + bg[i] * (1 - a)).concat(1) as RGBA
}

function luminance([r, g, b]: RGBA): number {
  const lin = (c: number) => {
    const s = c / 255
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4
  }
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b)
}

function ratio(a: RGBA, b: RGBA): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x)
  return (hi + 0.05) / (lo + 0.05)
}

/** A token resolved to an opaque colour: layered over canvas when translucent. */
function solid(theme: Theme, role: string, base?: RGBA): RGBA {
  const t = TOKENS[theme]
  const value = t[role]
  if (value === undefined) throw new Error(`${theme} has no --t-${role}`)
  const canvas = parse(t.canvas)
  return over(parse(value), base ?? canvas)
}

function contrast(theme: Theme, fg: string, bg: string): number {
  const background = solid(theme, bg)
  return ratio(over(parse(TOKENS[theme][fg]), background), background)
}

const TEXT_ROLES = [
  'text-strong',
  'text',
  'muted',
  'head',
  'accent',
  'ok',
  'warn',
  'code-plain',
  'line-number',
  'syntax-keyword',
  'syntax-string',
  'syntax-function',
  'syntax-number',
]
const SURFACES = ['canvas', 'panel', 'code']

describe('tokens.css', () => {
  it('defines all three themes', () => {
    expect(Object.keys(TOKENS).sort()).toEqual([...THEME_NAMES])
  })

  it('scopes each theme by attribute alone, so a nested data-theme works', () => {
    for (const theme of THEME_NAMES) {
      const selectors = [...CSS.matchAll(/([^{}]+)\{/g)]
        .map((m) => m[1])
        .filter((sel) => sel.includes(`[data-theme="${theme}"]`))
        .flatMap((sel) => sel.split(',').map((x) => x.trim()))
      expect(selectors, theme).toContain(`[data-theme="${theme}"]`)
    }
  })

  it('defines the same --t-* names in every theme', () => {
    const names = THEME_NAMES.map((t) => Object.keys(TOKENS[t]).sort())
    expect(names[1]).toEqual(names[0])
    expect(names[2]).toEqual(names[0])
  })

  it('defines every role the spec and the utilities need', () => {
    const required = [
      ...TEXT_ROLES,
      ...SURFACES,
      'panel-raised', 'footer', 'go', 'go-press', 'go-hover', 'on-go', 'go-rim',
      'glow', 'on-accent', 'focus', 'wash', 'wash-strong', 'ring', 'edge', 'edge-strong',
      'chip', 'chip-edge', 'rim', 'shadow', 'wrong-line', 'band-edge', 'verdict-band',
      'band-tint', 'spot', 'shelf-spot', 'node', 'lattice',
      'success-wash', 'danger-wash', 'info-wash',
    ]
    for (const theme of THEME_NAMES) {
      const missing = required.filter((r) => !(r in TOKENS[theme]))
      expect(missing, theme).toEqual([])
    }
  })

  describe.each(THEME_NAMES)('%s', (theme) => {
    it.each(TEXT_ROLES.flatMap((r) => SURFACES.map((s) => [r, s])))(
      '%s on %s is at least 4.5:1',
      (role, surface) => {
        expect(contrast(theme, role, surface)).toBeGreaterThanOrEqual(4.5)
      },
    )

    it('on-go on go is at least 4.5:1, at rest, hover and press', () => {
      for (const bg of ['go', 'go-hover', 'go-press']) {
        expect(contrast(theme, 'on-go', bg), bg).toBeGreaterThanOrEqual(4.5)
      }
    })

    it('on-accent on accent is at least 4.5:1', () => {
      expect(contrast(theme, 'on-accent', 'accent')).toBeGreaterThanOrEqual(4.5)
    })

    // `ring` is exempt: a decorative wash edge per DESIGN.md, not a focus or component-identifying border (WCAG 1.4.11); every focus-visible state uses `focus`.
    it.each(['edge-strong', 'chip-edge', 'focus'])('%s is at least 3:1 against canvas', (role) => {
      expect(contrast(theme, role, 'canvas')).toBeGreaterThanOrEqual(3)
    })

    it.each(['canvas', 'panel', 'panel-raised', 'code'])('focus is at least 3:1 on %s', (surface) => {
      expect(contrast(theme, 'focus', surface)).toBeGreaterThanOrEqual(3)
    })

    it.each([
      ['ok', 'success-wash'],
      ['warn', 'danger-wash'],
      ['accent', 'info-wash'],
      ['text', 'success-wash'],
      ['text', 'danger-wash'],
      ['text', 'info-wash'],
    ])('%s on %s (over canvas and panel) is at least 4.5:1', (fg, wash) => {
      for (const base of ['canvas', 'panel']) {
        const bg = solid(theme, wash, solid(theme, base))
        const fgc = over(parse(TOKENS[theme][fg]), bg)
        expect(ratio(fgc, bg), `${fg} on ${wash} over ${base}`).toBeGreaterThanOrEqual(4.5)
      }
    })

    it('every text role on panel-raised is at least 4.5:1', () => {
      for (const role of TEXT_ROLES) {
        const bg = solid(theme, 'panel-raised')
        expect(ratio(over(parse(TOKENS[theme][role]), bg), bg), role).toBeGreaterThanOrEqual(4.5)
      }
    })
  })

  // The lesson card (Task 8): text on the shelf band (band-tint over canvas),
  // code on a wrong line (line-wrong over code), pieces on chips, and the
  // gap outlines against the code panel.
  describe.each(THEME_NAMES)('lesson card, %s', (theme) => {
    const on = (fg: string, bg: RGBA) => ratio(over(parse(TOKENS[theme][fg]), bg), bg)
    const band = () => solid(theme, 'band-tint')
    const wrongLine = () => solid(theme, 'line-wrong', solid(theme, 'code'))

    it.each(['text', 'text-strong', 'muted', 'warn', 'ok', 'accent'])('%s on the band is at least 4.5:1', (role) => {
      expect(on(role, band())).toBeGreaterThanOrEqual(4.5)
    })

    it('text-strong on the hint and undo pills (wash over the band) is at least 4.5:1', () => {
      expect(on('text-strong', solid(theme, 'wash', band()))).toBeGreaterThanOrEqual(4.5)
    })

    it.each([
      'code-plain',
      'warn',
      'syntax-keyword',
      'syntax-string',
      'syntax-function',
      'syntax-number',
    ])('%s on a wrong line is at least 4.5:1', (role) => {
      expect(on(role, wrongLine())).toBeGreaterThanOrEqual(4.5)
    })

    it('code on a chip in the code, and a piece in the bank, are at least 4.5:1', () => {
      expect(on('code-plain', solid(theme, 'chip', solid(theme, 'code')))).toBeGreaterThanOrEqual(4.5)
      expect(on('text-strong', solid(theme, 'chip'))).toBeGreaterThanOrEqual(4.5)
      expect(on('muted', solid(theme, 'chip'))).toBeGreaterThanOrEqual(4.5)
    })

    it.each([
      ['accent', 'code'],
      ['edge-strong', 'code'],
      ['chip-edge', 'code'],
      ['focus', 'line-wrong'],
    ])('the %s outline is at least 3:1 on %s', (role, surface) => {
      const bg = surface === 'line-wrong' ? wrongLine() : solid(theme, surface)
      expect(on(role, bg)).toBeGreaterThanOrEqual(3)
    })

    it('a warn gap outline on a wrong line is at least 3:1', () => {
      expect(on('warn', wrongLine())).toBeGreaterThanOrEqual(3)
    })
  })

  it('never tints a surface rose in the dark themes (danger-wash is the neutral wash-strong)', () => {
    for (const theme of ['graphite', 'midnight'] as const) {
      expect(TOKENS[theme]['danger-wash']).toBe(TOKENS[theme]['wash-strong'])
    }
  })

  it('has no translucent error fill in frost', () => {
    expect(parse(TOKENS.frost['danger-wash'])[3]).toBe(1)
  })

  it('uses the exact footer colours from the spec', () => {
    expect(TOKENS.frost.footer).toBe('#e7edf6')
    expect(TOKENS.graphite.footer).toBe('#08090b')
    expect(TOKENS.midnight.footer).toBe('#051025')
  })

  it('applies the spec overrides on top of DESIGN.md', () => {
    expect(TOKENS.midnight.muted).toBe('#9cb5d8')
    expect(TOKENS.midnight.code).toBe('#0c1d3d')
    for (const theme of THEME_NAMES) expect(TOKENS[theme].go).toBe('#1f5fbf')
  })
})

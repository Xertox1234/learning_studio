import { describe, it, expect } from 'vitest'
import { EditorState } from '@codemirror/state'
import { EditorView } from '@codemirror/view'
import { tokenEditorTheme, tokenThemeSpec, tokenHighlightSpec, tokenHighlighting } from './tokenTheme'

describe('tokenEditorTheme', () => {
  it('paints the editor from the code surface role and writes no hex literal', () => {
    const spec = JSON.stringify(tokenThemeSpec)
    expect(spec).toContain('var(--t-code)')
    expect(spec).toContain('var(--t-code-plain)')
    expect(spec).toContain('var(--t-line-number)')
    expect(spec).toContain('var(--t-wash-strong)')
    expect(spec).toContain('var(--t-focus)')
    expect(spec).not.toContain('#')
  })

  it('uses the mono font', () => {
    const scroller = tokenThemeSpec['.cm-scroller'] as { fontFamily: string }
    expect(scroller.fontFamily).toBe('var(--font-mono)')
  })

  it('keeps a visible focus outline on the focused editor', () => {
    const rule = tokenThemeSpec['&.cm-focused'] as { outline: string; outlineOffset?: string }
    expect(rule.outline).not.toBe('none')
    expect(rule.outline).toContain('var(--t-focus)')
  })

  it('colours syntax only from the syntax roles and the plain-code role', () => {
    const colours = tokenHighlightSpec.map(rule => rule.color)
    expect(colours.length).toBeGreaterThan(0)
    for (const colour of colours) expect(colour).toMatch(/^var\(--t-(syntax-(keyword|string|function|number)|code-plain|line-number)\)$/)
    expect(new Set(colours)).toContain('var(--t-syntax-keyword)')
    expect(new Set(colours)).toContain('var(--t-syntax-string)')
  })

  it('builds extensions that a real editor state accepts, for both modes', () => {
    for (const isDark of [true, false]) {
      const state = EditorState.create({ doc: 'x = 1', extensions: tokenEditorTheme(isDark) })
      expect(state.facet(EditorView.darkTheme)).toBe(isDark)
    }
  })

  it('themes the popups and match highlights too, with no hex literal', () => {
    for (const sel of ['.cm-tooltip', '.cm-panels', '.cm-searchMatch', '.cm-selectionMatch', '.cm-foldPlaceholder', '.cm-nonmatchingBracket, &.cm-focused .cm-nonmatchingBracket', '.cm-tooltip-autocomplete ul li[aria-selected]', '.cm-searchMatch.cm-searchMatch-selected']) {
      const rule = (tokenThemeSpec as Record<string, unknown>)[sel]
      expect(rule, sel).toBeTruthy()
      expect(JSON.stringify(rule)).not.toContain('#')
    }
  })

  it('offers a highlighting-only extension built from the same syntax spec', () => {
    expect(tokenHighlighting).toBeTruthy()
    const state = EditorState.create({ doc: 'x', extensions: tokenHighlighting })
    expect(state.doc.toString()).toBe('x')
    expect(JSON.stringify(tokenHighlightSpec.map(r => r.color))).toContain('var(--t-syntax-keyword)')
  })
})

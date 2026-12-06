import { describe, it, expect } from 'vitest'
import { EditorState } from '@codemirror/state'
import { EditorView } from '@codemirror/view'
import { tokenEditorTheme, tokenThemeSpec, tokenHighlightSpec } from './tokenTheme'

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
})

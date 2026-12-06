import type { Extension } from '@codemirror/state'
import { EditorView } from '@codemirror/view'
import { HighlightStyle, syntaxHighlighting } from '@codemirror/language'
import { tags as t, type Tag } from '@lezer/highlight'

/*
 * The one CodeMirror theme for every editor in the app. It holds no colour of
 * its own: each value is a `var(--t-…)` role from src/styles/tokens.css, so
 * the editor changes with the page theme and needs no rebuild when it does.
 * Per-editor layout (padding, border, font size) stays in each component.
 */

const mono = "'Consolas', 'Monaco', 'Courier New', monospace"

export const tokenThemeSpec = {
  '&': {
    backgroundColor: 'var(--t-code)',
    color: 'var(--t-code-plain)',
  },
  '.cm-scroller': {
    fontFamily: mono,
    backgroundColor: 'var(--t-code)',
  },
  '.cm-content': {
    color: 'var(--t-code-plain)',
    caretColor: 'var(--t-focus)',
  },
  '.cm-cursor, .cm-dropCursor': {
    borderLeftColor: 'var(--t-focus)',
  },
  '&.cm-focused': {
    outline: 'none',
  },
  '&.cm-focused > .cm-scroller > .cm-selectionLayer .cm-selectionBackground, .cm-selectionBackground, .cm-content ::selection': {
    backgroundColor: 'var(--t-wash-strong)',
  },
  '.cm-gutters': {
    backgroundColor: 'var(--t-code)',
    color: 'var(--t-line-number)',
    border: 'none',
  },
  '.cm-activeLine': { backgroundColor: 'transparent' },
  '.cm-activeLineGutter': { backgroundColor: 'transparent' },
  '.cm-matchingBracket, &.cm-focused .cm-matchingBracket': {
    backgroundColor: 'var(--t-wash-strong)',
    outline: '1px solid var(--t-line-number)',
  },
} as const

export const tokenHighlightSpec: { tag: Tag | Tag[]; color: string }[] = [
  { tag: [t.keyword, t.controlKeyword, t.operatorKeyword, t.definitionKeyword, t.moduleKeyword, t.modifier, t.self, t.null, t.bool, t.atom], color: 'var(--t-syntax-keyword)' },
  { tag: [t.string, t.special(t.string), t.regexp, t.escape], color: 'var(--t-syntax-string)' },
  { tag: [t.function(t.variableName), t.function(t.propertyName), t.definition(t.variableName), t.className, t.typeName, t.tagName], color: 'var(--t-syntax-function)' },
  { tag: [t.number, t.integer, t.float], color: 'var(--t-syntax-number)' },
  { tag: [t.comment, t.lineComment, t.blockComment, t.docComment], color: 'var(--t-line-number)' },
  { tag: [t.variableName, t.propertyName, t.operator, t.punctuation, t.bracket, t.attributeName, t.name], color: 'var(--t-code-plain)' },
]

export function tokenEditorTheme(isDark: boolean): Extension[] {
  return [
    EditorView.theme(tokenThemeSpec, { dark: isDark }),
    syntaxHighlighting(HighlightStyle.define(tokenHighlightSpec)),
  ]
}

import { useEffect, useRef } from 'react'
import { Compartment, EditorState } from '@codemirror/state'
import { EditorView, lineNumbers } from '@codemirror/view'
import { defaultHighlightStyle, syntaxHighlighting } from '@codemirror/language'
import { oneDarkHighlightStyle } from '@codemirror/theme-one-dark'
import { python } from '@codemirror/lang-python'
import { html } from '@codemirror/lang-html'
import { blankFields } from './blankFields'
import type { PuzzleStore } from './puzzleStore'

interface Props {
  template: string
  language: 'python' | 'html'
  store: PuzzleStore
  isDark: boolean
  onEnter: () => void
}

const highlighting = (isDark: boolean) =>
  syntaxHighlighting(isDark ? oneDarkHighlightStyle : defaultHighlightStyle)

// Layout only; colours come from CSS variables in puzzle.css so light and dark
// switch without touching the editor.
const layout = EditorView.theme({
  '&': { backgroundColor: 'transparent', color: 'inherit' },
  '&.cm-focused': { outline: 'none' },
  '.cm-scroller': { fontFamily: 'inherit', lineHeight: 'var(--pz-line)', overflowX: 'auto' },
  '.cm-content': { padding: '14px 0', caretColor: 'transparent', cursor: 'default' },
  '.cm-line': { padding: '0 18px 0 10px' },
  '.cm-gutters': { backgroundColor: 'transparent', border: 'none', color: 'var(--pz-faint)' },
  '.cm-lineNumbers .cm-gutterElement': { padding: '0 4px 0 14px', minWidth: '2.2ch' },
})

/**
 * A read-only code view whose placeholders are live fields. The editor is created
 * once per card; theme changes go through a Compartment instead of a rebuild.
 */
export default function PuzzleCode({ template, language, store, isDark, onEnter }: Props) {
  const host = useRef<HTMLDivElement>(null)
  const view = useRef<EditorView | null>(null)
  const themeSlot = useRef(new Compartment())
  const onEnterRef = useRef(onEnter)
  const isDarkAtCreate = useRef(isDark)

  useEffect(() => {
    onEnterRef.current = onEnter
  }, [onEnter])

  useEffect(() => {
    if (!host.current) return
    const v = new EditorView({
      parent: host.current,
      state: EditorState.create({
        doc: template,
        extensions: [
          EditorState.readOnly.of(true),
          EditorView.editable.of(false),
          language === 'python' ? python() : html(),
          themeSlot.current.of(highlighting(isDarkAtCreate.current)),
          lineNumbers(),
          layout,
          blankFields(store, { onEnter: () => onEnterRef.current() }),
        ],
      }),
    })
    view.current = v
    return () => {
      v.destroy()
      view.current = null
    }
  }, [template, language, store])

  useEffect(() => {
    view.current?.dispatch({ effects: themeSlot.current.reconfigure(highlighting(isDark)) })
  }, [isDark])

  return <div ref={host} className="pz-code" />
}

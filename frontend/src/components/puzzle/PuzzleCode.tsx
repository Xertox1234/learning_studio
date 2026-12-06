import { useEffect, useRef } from 'react'
import { Compartment, EditorState, type Extension } from '@codemirror/state'
import { EditorView, lineNumbers } from '@codemirror/view'
import { defaultHighlightStyle, syntaxHighlighting } from '@codemirror/language'
import { oneDarkHighlightStyle } from '@codemirror/theme-one-dark'
import { python } from '@codemirror/lang-python'
import { javascript } from '@codemirror/lang-javascript'
import { html } from '@codemirror/lang-html'
import { css } from '@codemirror/lang-css'
import { java } from '@codemirror/lang-java'
import { cpp } from '@codemirror/lang-cpp'
import { blankFields } from './blankFields'
import type { PuzzleStore } from './puzzleStore'
import type { PuzzleLanguage, PuzzleSpec } from './types'
import './puzzle.css'

interface Props {
  spec: PuzzleSpec
  store: PuzzleStore
  isDark: boolean
  onEnter: () => void
}

const LANGUAGE: Record<PuzzleLanguage, () => Extension> = {
  python,
  javascript,
  html,
  css,
  java,
  cpp,
}

const highlighting = (isDark: boolean): Extension =>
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
 * once per puzzle; theme and language changes go through Compartments instead of
 * a rebuild, so the fields (and focus inside them) survive.
 */
export default function PuzzleCode({ spec, store, isDark, onEnter }: Props) {
  const host = useRef<HTMLDivElement>(null)
  const view = useRef<EditorView | null>(null)
  const themeSlot = useRef(new Compartment())
  const languageSlot = useRef(new Compartment())
  const onEnterRef = useRef(onEnter)
  const isDarkAtCreate = useRef(isDark)
  const languageAtCreate = useRef(spec.language)
  const { template, language } = spec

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
          languageSlot.current.of(LANGUAGE[languageAtCreate.current]()),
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
  }, [template, store])

  useEffect(() => {
    view.current?.dispatch({ effects: themeSlot.current.reconfigure(highlighting(isDark)) })
  }, [isDark])

  useEffect(() => {
    view.current?.dispatch({ effects: languageSlot.current.reconfigure(LANGUAGE[language]()) })
  }, [language])

  return <div ref={host} className="pz-code" />
}

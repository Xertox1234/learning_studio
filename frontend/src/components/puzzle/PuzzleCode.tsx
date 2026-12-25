import { useEffect, useRef } from 'react'
import { Compartment, EditorState, type Extension } from '@codemirror/state'
import { EditorView, lineNumbers } from '@codemirror/view'
import { python } from '@codemirror/lang-python'
import { javascript } from '@codemirror/lang-javascript'
import { html } from '@codemirror/lang-html'
import { css } from '@codemirror/lang-css'
import { java } from '@codemirror/lang-java'
import { cpp } from '@codemirror/lang-cpp'
import { tokenHighlighting } from '../code-editor/tokenTheme'
import { blankFields } from './blankFields'
import { linkMarks, setSelection, type CodeSelection } from './linkMarks'
import { hangingIndent } from './hangingIndent'
import { wrongLines } from './wrongLines'
import type { PuzzleStore } from './puzzleStore'
import type { PuzzleLanguage, PuzzleSpec } from './types'
import './puzzle.css'

interface Props {
  spec: PuzzleSpec
  store: PuzzleStore
  /** Kept for callers; colours come from role tokens and need no flag. */
  isDark?: boolean
  onEnter: () => void
  /** The element to show in the code (HTML beside its page). Left out, the code links to nothing. */
  selection?: CodeSelection | null
  /** With `selection`: a tap on the code outside a gap, in template positions. */
  onPick?: (at: number, line: { from: number; to: number }) => void
}

const LANGUAGE: Record<PuzzleLanguage, () => Extension> = {
  python,
  javascript,
  html,
  css,
  java,
  cpp,
}

// Layout only; colours come from CSS variables in puzzle.css so light and dark
// switch without touching the editor.
const layout = EditorView.theme({
  '&': { backgroundColor: 'transparent', color: 'inherit' },
  '&.cm-focused': { outline: 'none' },
  '.cm-scroller': { fontFamily: 'inherit', lineHeight: 'var(--pz-line)', overflowX: 'auto' },
  // minWidth 0: one wide piece must not widen every line past the edge.
  '.cm-content': { padding: '14px 0', caretColor: 'transparent', cursor: 'default', minWidth: 0 },
  '.cm-line': { padding: '0 18px 0 10px' },
  '.cm-gutters': { backgroundColor: 'transparent', border: 'none', color: 'var(--pz-faint)' },
  '.cm-lineNumbers .cm-gutterElement': { padding: '0 4px 0 14px', minWidth: '2.2ch' },
})

/**
 * A read-only code view whose placeholders are live fields. The editor is created
 * once per puzzle; language changes go through a Compartment instead of
 * a rebuild, so the fields (and focus inside them) survive.
 */
export default function PuzzleCode({ spec, store, onEnter, selection, onPick }: Props) {
  const host = useRef<HTMLDivElement>(null)
  const view = useRef<EditorView | null>(null)
  const languageSlot = useRef(new Compartment())
  const onEnterRef = useRef(onEnter)
  // What a rebuilt editor starts with. Kept up to date below: a rebuild for a new template
  // or store in the same language doesn't run the language effect.
  const languageRef = useRef(spec.language)
  const { template, language } = spec
  const linked = selection !== undefined
  const onPickRef = useRef(onPick)

  useEffect(() => {
    onEnterRef.current = onEnter
    onPickRef.current = onPick
  }, [onEnter, onPick])

  useEffect(() => {
    if (!host.current) return
    const v = new EditorView({
      parent: host.current,
      state: EditorState.create({
        doc: template,
        extensions: [
          EditorState.readOnly.of(true),
          EditorView.editable.of(false),
          languageSlot.current.of(LANGUAGE[languageRef.current]()),
          tokenHighlighting,
          lineNumbers(),
          // Wrap, so no gap sits past the edge of a narrow screen.
          EditorView.lineWrapping,
          hangingIndent(),
          layout,
          blankFields(store, { onEnter: () => onEnterRef.current() }),
          wrongLines(store),
          linked ? linkMarks((at, line) => onPickRef.current?.(at, line)) : [],
        ],
      }),
    })
    view.current = v
    // A placed piece, a longer answer or a font arriving late can wrap a line without
    // CodeMirror seeing it. Measure again, or the line numbers below stay where they were.
    const resized =
      typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(() => v.requestMeasure())
    resized?.observe(v.contentDOM)
    return () => {
      resized?.disconnect()
      v.destroy()
      view.current = null
    }
  }, [template, store, linked])

  // On every render, not only for a new selection: a gap redraws its pieces when one is armed.
  useEffect(() => {
    if (selection !== undefined) view.current?.dispatch({ effects: setSelection.of(selection) })
  })

  useEffect(() => {
    languageRef.current = language
    view.current?.dispatch({ effects: languageSlot.current.reconfigure(LANGUAGE[language]()) })
  }, [language])

  return <div ref={host} className="pz-code" />
}

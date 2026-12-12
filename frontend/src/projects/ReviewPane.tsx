import { useMemo } from 'react'
import CodeMirror from '@uiw/react-codemirror'
import { html } from '@codemirror/lang-html'
import { css } from '@codemirror/lang-css'
import { javascript } from '@codemirror/lang-javascript'
import { unifiedMergeView } from '@codemirror/merge'
import { EditorView } from '@codemirror/view'
import { useTheme } from '../contexts/ThemeContext'
import { tokenEditorTheme } from '../components/code-editor/tokenTheme'
import { languageFor } from './CodePane'

const button =
  'min-h-11 rounded-lg bg-wash px-3 py-1 text-sm font-medium text-strong transition-colors hover:bg-wash-strong focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus'

const fill = EditorView.theme({
  '&': { height: '100%' },
  '.cm-scroller': { overflow: 'auto' },
})

/*
 * The merge view's own colours, in token roles. Its built-in rules reach four classes, some
 * through its light and dark variants, so each rule here repeats `cm-merge-b` to outrank them
 * in both themes. `background` (not only the colour) replaces its gradient underlines.
 */
const M = '&.cm-merge-b.cm-merge-b'
const mergeColours = EditorView.theme({
  [`${M} .cm-changedLine, ${M} .cm-inlineChangedLine`]: {
    backgroundColor: 'var(--t-success-wash)',
  },
  [`${M} .cm-changedText`]: {
    background: 'var(--t-success-wash)',
    textDecoration: 'underline',
    textDecorationColor: 'var(--t-ok)',
  },
  [`${M} .cm-deletedChunk`]: {
    backgroundColor: 'var(--t-danger-wash)',
  },
  [`${M} .cm-deletedChunk .cm-deletedText, ${M} .cm-deletedText`]: {
    background: 'var(--t-danger-wash)',
    textDecoration: 'line-through',
    textDecorationColor: 'var(--t-muted)',
  },
  [`${M} .cm-changedLineGutter, ${M} .cm-inlineChangedLineGutter`]: {
    background: 'var(--t-ok)',
  },
  [`${M} .cm-deletedLineGutter`]: {
    background: 'var(--t-edge-strong)',
  },
  [`${M} .cm-collapsedLines`]: {
    color: 'var(--t-muted)',
    background: 'var(--t-wash)',
  },
})

type Props = {
  /** The project's file of this name as it is now, or null when the suggestion is a new file. */
  current: string | null
  name: string
  suggested: string
  /** The project already holds exactly the suggested content: nothing to apply. */
  same?: boolean
  onApply: () => void
  onClose: () => void
}

/** A read-only look at a suggested file, compared with the file as it is now. */
export default function ReviewPane({ current, name, suggested, same = false, onApply, onClose }: Props) {
  const { theme } = useTheme()
  const isDark = theme !== 'frost'

  const extensions = useMemo(() => {
    const language = languageFor(name)
    return [
      language === 'html' ? html() : language === 'css' ? css() : language === 'javascript' ? javascript() : [],
      tokenEditorTheme(isDark),
      fill,
      mergeColours,
      EditorView.contentAttributes.of({
        'aria-label': `Suggested version of ${name}`,
        'aria-readonly': 'true',
        // Not editable, but still reachable by keyboard so the text can be scrolled and read.
        tabindex: '0',
      }),
      current === null ? [] : unifiedMergeView({ original: current, mergeControls: false }),
    ]
  }, [name, isDark, current])

  return (
    <section aria-label={`Review of ${name}`} className="flex h-full min-h-0 flex-col bg-code">
      <div className="flex shrink-0 flex-wrap items-center gap-2 border-b border-edge bg-panel px-3 py-1">
        <p className="min-w-0 flex-1 text-sm">
          <span className="break-all font-mono text-strong">{name}</span>{' '}
          <span className="text-muted">{current === null ? '(new file)' : '(compared with your file)'}</span>
        </p>
        {same ? (
          <p className="text-sm text-muted">Already in your project</p>
        ) : (
          <button type="button" className={button} onClick={onApply}>
            Apply
          </button>
        )}
        <button type="button" className={button} onClick={onClose}>
          Close
        </button>
      </div>
      <div className="min-h-0 flex-1">
        <CodeMirror
          // The merge view reads the original once, when the editor starts: a new one starts over.
          key={current === null ? 'new' : `file:${current}`}
          value={suggested}
          editable={false}
          readOnly
          extensions={extensions}
          theme="none"
          height="100%"
          className="h-full"
          basicSetup={{ foldGutter: false, highlightSelectionMatches: false }}
        />
      </div>
    </section>
  )
}

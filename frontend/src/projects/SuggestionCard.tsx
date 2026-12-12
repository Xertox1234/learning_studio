import { useEffect, useId, useRef } from 'react'
import type { SuggestedFile } from './types'
import type { SuggestionView } from './useSuggestionApply'

const button =
  'min-h-11 rounded-lg bg-wash px-3 py-1 text-sm font-medium text-strong transition-colors hover:bg-wash-strong focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus'

type Props = {
  file: SuggestedFile
  // How the suggestion compares with the project now, from suggestionState.
  state: 'new' | 'changed' | 'same'
  view: SuggestionView
  onReview: () => void
  onApply: () => void
  onUndo: () => void
}

export default function SuggestionCard({ file, state, view, onReview, onApply, onUndo }: Props) {
  const noteId = useId()
  const cardRef = useRef<HTMLDivElement>(null)
  const undoRef = useRef<HTMLButtonElement>(null)
  const applyRef = useRef<HTMLButtonElement>(null)
  // The pressed button goes away once Apply or Undo has worked: focus moves to what replaced it.
  const moveFocus = useRef(false)

  const { applied, undoable, error } = view
  useEffect(() => {
    if (!moveFocus.current) return
    moveFocus.current = false
    ;(undoRef.current ?? applyRef.current ?? cardRef.current)?.focus()
  }, [applied, undoable])
  // A refused Apply leaves the buttons in place, and focus with them.
  useEffect(() => {
    if (error) moveFocus.current = false
  }, [error])

  let body
  if (applied && undoable) {
    body = (
      <div className="flex flex-wrap items-center gap-2">
        <p id={noteId} className="text-sm text-default">
          Applied
        </p>
        <button
          type="button"
          ref={undoRef}
          aria-describedby={noteId}
          className={button}
          onClick={() => {
            moveFocus.current = true
            onUndo()
          }}
        >
          Undo
        </button>
      </div>
    )
  } else if (applied) {
    body = <p className="text-sm text-default">Added. Delete the file from the list if you do not want it.</p>
  } else if (state === 'same') {
    body = <p className="text-sm text-muted">Already in your project</p>
  } else {
    body = (
      <div className="flex flex-wrap gap-2">
        <button type="button" className={button} onClick={onReview}>
          Review
        </button>
        <button
          type="button"
          ref={applyRef}
          className={button}
          onClick={() => {
            moveFocus.current = true
            onApply()
          }}
        >
          Apply
        </button>
      </div>
    )
  }

  return (
    <div
      ref={cardRef}
      role="group"
      aria-label={file.name}
      tabIndex={-1}
      className="space-y-2 rounded-lg border border-edge bg-panel p-2 focus-visible:outline-2 focus-visible:outline-focus"
    >
      <div className="flex items-baseline justify-between gap-2">
        <span className="min-w-0 break-all font-mono text-sm text-strong">{file.name}</span>
        {!applied && state !== 'same' && <span className="shrink-0 text-xs text-muted">{state}</span>}
      </div>
      {body}
      {error && (
        <p role="alert" className="text-sm text-danger">
          {error}
        </p>
      )}
    </div>
  )
}

import { useEffect, useRef } from 'react'
import { isTyping } from './isTyping'
import type { Puzzle } from './usePuzzle'

/** The note shown once a hint has been used or after a wrong check. */
export const HINT_NOTE = 'Hints are free. The third shows the answer.'

function label(left: number): string {
  return left === 1 ? 'Show answer' : `Hint · ${left} left`
}

/**
 * Asks for the next generated hint. H does the same from anywhere on the page,
 * except while typing in a field. Hidden once the puzzle is correct or the
 * answer has been shown.
 */
export default function HintButton({
  puzzle,
  onAnswerShown,
  shortcut = true,
}: {
  puzzle: Puzzle
  /** False where the card is one part of a longer page, so a stray H there does not spend a hint. */
  shortcut?: boolean
  /** Called after the last hint when the button had focus, so the caller can move it (it disappears). */
  onAnswerShown?: () => void
}) {
  const { hint, hintsLeft, status } = puzzle
  const button = useRef<HTMLButtonElement>(null)
  const hidden = status === 'correct' || hintsLeft === 0

  const hintRef = useRef(hint)
  useEffect(() => {
    hintRef.current = hint
  }, [hint])

  useEffect(() => {
    if (hidden || !shortcut) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'h' && e.key !== 'H') return
      // A held key repeats; it must not run through every hint to the answer.
      if (e.repeat || e.metaKey || e.ctrlKey || e.altKey || e.defaultPrevented || isTyping(e.target)) {
        return
      }
      e.preventDefault()
      hintRef.current()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [hidden, shortcut])

  if (hidden) return null
  return (
    <button
      ref={button}
      type="button"
      className="pz-hint"
      onClick={() => {
        const last = hintsLeft === 1
        const focused = document.activeElement === button.current
        hint()
        if (last && focused) onAnswerShown?.()
      }}
    >
      {label(hintsLeft)}
      {shortcut && (
        <kbd className="pz-hint-kbd" aria-hidden>
          H
        </kbd>
      )}
    </button>
  )
}

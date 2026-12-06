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
export default function HintButton({ puzzle }: { puzzle: Puzzle }) {
  const { hint, hintsLeft, status } = puzzle
  const hidden = status === 'correct' || hintsLeft === 0

  const hintRef = useRef(hint)
  useEffect(() => {
    hintRef.current = hint
  }, [hint])

  useEffect(() => {
    if (hidden) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'h' && e.key !== 'H') return
      if (e.metaKey || e.ctrlKey || e.altKey || e.defaultPrevented || isTyping(e.target)) return
      e.preventDefault()
      hintRef.current()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [hidden])

  if (hidden) return null
  return (
    <button type="button" className="pz-hint" onClick={hint}>
      {label(hintsLeft)}
      <kbd className="pz-hint-kbd" aria-hidden>
        H
      </kbd>
    </button>
  )
}

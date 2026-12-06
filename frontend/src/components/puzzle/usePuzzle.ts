import { useCallback, useMemo, useSyncExternalStore } from 'react'
import { grade } from './grade'
import { PuzzleStore } from './puzzleStore'
import type { PuzzleSpec } from './types'

export type PuzzleStatus = 'answering' | 'correct' | 'incorrect'

export interface Puzzle {
  store: PuzzleStore
  status: PuzzleStatus
  /** Every blank holds an answer, so Check can run. */
  complete: boolean
  /** Mark every blank; returns `{ "1": true, "2": false }`, keyed by the bare number. */
  check: () => Record<string, boolean>
}

/** One store per spec, plus the status React needs to draw the card and its footer. */
export function usePuzzle(spec: PuzzleSpec): Puzzle {
  const store = useMemo(() => new PuzzleStore(spec), [spec])
  const snap = useSyncExternalStore(store.subscribe, store.getSnapshot)

  const marks = Object.values(snap.marks)
  const status: PuzzleStatus =
    marks.length === 0 ? 'answering' : marks.every((m) => m === 'correct') ? 'correct' : 'incorrect'

  const check = useCallback(() => {
    const result = grade(spec, store)
    store.setMarks(result)
    return Object.fromEntries(
      spec.blanks.map((b) => [b.id.slice(b.id.indexOf('_') + 1), result[b.id] === 'correct']),
    )
  }, [spec, store])

  return { store, status, complete: store.isComplete(), check }
}

import { useCallback, useMemo, useState, useSyncExternalStore } from 'react'
import { grade } from './grade'
import { nextHint } from './hints'
import { PuzzleStore } from './puzzleStore'
import { recordHint, type HintTarget } from './recordHint'
import type { PuzzleSpec } from './types'

export type PuzzleStatus = 'answering' | 'correct' | 'incorrect'

export interface Puzzle {
  store: PuzzleStore
  status: PuzzleStatus
  /** Every blank holds an answer, so Check can run. */
  complete: boolean
  /** Mark every blank; returns `{ "1": true, "2": false }`, keyed by the bare number. */
  check: () => Record<string, boolean>
  /** Hints not yet used on this puzzle: 3, 2, 1, 0. Starting over does not give them back. */
  hintsLeft: number
  /** What the last hint said, for the live region; '' before any. */
  hintMessage: string
  /**
   * Every hint message shown so far on this puzzle, oldest first, whoever asked
   * (the card's button, H, or the hints panel), so the panel can show them all.
   */
  hintMessages: readonly string[]
  /**
   * Use the next hint. Does nothing once the puzzle is correct or no hints are left.
   * A hint marks its gap and moves focus there; `{ focus: false }` leaves focus where it is.
   */
  hint: (options?: { focus?: boolean }) => void
}

interface Current {
  key: string
  spec: PuzzleSpec
  store: PuzzleStore
  /** Hints used; kept with the store so both start fresh for a new puzzle. */
  used: number
  /** Every hint message so far, oldest first. */
  messages: readonly string[]
}

function fresh(key: string, spec: PuzzleSpec): Current {
  return { key, spec, store: new PuzzleStore(spec), used: 0, messages: [] }
}

/**
 * One store per puzzle, plus the status React needs to draw the card and its footer.
 * The store is state, not a memo, and is rebuilt only when the puzzle's place (`target`)
 * or the spec's content changes, so a caller that re-parses its block on every render keeps
 * the answers, and two exercises with the same content don't share them.
 */
export function usePuzzle(input: PuzzleSpec, target?: HintTarget): Puzzle {
  const pageId = target?.pageId
  const puzzleKey = target?.puzzleKey
  const key = useMemo(() => JSON.stringify([pageId, puzzleKey, input]), [pageId, puzzleKey, input])
  const [stored, setCurrent] = useState(() => fresh(key, input))
  let current = stored
  if (current.key !== key) {
    // A different puzzle: start fresh (React's "adjust state during render" pattern).
    current = fresh(key, input)
    setCurrent(current)
  }
  const { spec, store, used, messages } = current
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

  const hint = useCallback(
    (options?: { focus?: boolean }) => {
      if (store.isLocked()) return
      const next = nextHint(spec, store, used)
      if (!next) return
      if (options?.focus === false) store.withoutFocus(() => next.apply(store))
      else next.apply(store)
      setCurrent((c) =>
        c.store === store ? { ...c, used: c.used + 1, messages: [...c.messages, next.message] } : c,
      )
      if (pageId !== undefined && puzzleKey !== undefined) {
        recordHint({ pageId, puzzleKey }, next.level)
      }
    },
    [spec, store, used, pageId, puzzleKey],
  )

  return {
    store,
    status,
    complete: store.isComplete(),
    check,
    hintsLeft: 3 - used,
    hintMessage: messages.at(-1) ?? '',
    hintMessages: messages,
    hint,
  }
}

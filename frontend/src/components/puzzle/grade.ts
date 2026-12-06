import type { PuzzleStore } from './puzzleStore'
import type { Mark, PuzzleSpec } from './types'

/**
 * Mark one blank. A typed answer is trimmed and must equal one accepted answer
 * exactly (case matters). A slot must hold the expected token texts in order, so
 * two tokens with the same text are interchangeable.
 */
export function gradeBlank(spec: PuzzleSpec, store: PuzzleStore, id: string): Mark {
  const blank = spec.blanks.find((b) => b.id === id)
  const expected = spec.expected[id]
  let ok = false
  if (blank && expected?.kind === 'text') {
    ok = expected.accepted.includes(store.answerText(blank).trim())
  } else if (expected?.kind === 'slot') {
    const placed = (store.getSnapshot().slots[id] ?? []).map((t) => store.tokenText(t))
    ok =
      placed.length === expected.tokens.length && placed.every((t, i) => t === expected.tokens[i])
  }
  return ok ? 'correct' : 'incorrect'
}

/** Mark every blank. */
export function grade(spec: PuzzleSpec, store: PuzzleStore): Record<string, Mark> {
  const marks: Record<string, Mark> = {}
  for (const b of spec.blanks) marks[b.id] = gradeBlank(spec, store, b.id)
  return marks
}

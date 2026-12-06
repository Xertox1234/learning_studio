import type { PuzzleStore } from './puzzleStore'
import type { Mark, PuzzleSpec } from './types'

/**
 * Mark every blank. A typed answer is trimmed and must equal one accepted answer
 * exactly (case matters). A slot must hold the expected token texts in order, so
 * two tokens with the same text are interchangeable.
 */
export function grade(spec: PuzzleSpec, store: PuzzleStore): Record<string, Mark> {
  const marks: Record<string, Mark> = {}
  const { slots } = store.getSnapshot()
  for (const b of spec.blanks) {
    const expected = spec.expected[b.id]
    let ok = false
    if (expected?.kind === 'text') {
      ok = expected.accepted.includes(store.answerText(b).trim())
    } else if (expected?.kind === 'slot') {
      const placed = (slots[b.id] ?? []).map((id) => store.tokenText(id))
      ok =
        placed.length === expected.tokens.length &&
        placed.every((t, i) => t === expected.tokens[i])
    }
    marks[b.id] = ok ? 'correct' : 'incorrect'
  }
  return marks
}

import type { PuzzleStore } from './puzzleStore'
import type { PuzzleSpec } from './types'

/** The template with each placeholder replaced by the learner's answer. */
export function fillTemplate(spec: PuzzleSpec, store: PuzzleStore): string {
  let out = spec.template
  for (const b of store.blanks) {
    // A replacer function, so a `$` in an answer is not read as a pattern.
    out = out.replaceAll(`{{${b.id}}}`, () => store.answerText(b))
  }
  return out
}

// Hints generated from the answer the puzzle already holds, so every puzzle
// has them without anyone writing hint text. Three per puzzle, free:
//   1. ring the first wrong gap and say what it needs,
//   2. put the start of the answer in that gap,
//   3. fill every gap with the answer (the learner still presses Check).

import { gradeBlank } from './grade'
import type { PuzzleStore } from './puzzleStore'
import type { BlankDef, PuzzleSpec } from './types'

export type HintLevel = 1 | 2 | 3

export interface Hint {
  level: HintLevel
  /** The gap the hint acts on; null when every gap is already right. */
  targetId: string | null
  /** Announced to the learner. */
  message: string
  apply: (store: PuzzleStore) => void
}

export const ALL_RIGHT_MESSAGE = 'Everything looks right — check it.'

export function isGapRight(spec: PuzzleSpec, store: PuzzleStore, id: string): boolean {
  return gradeBlank(spec, store, id) === 'correct'
}

/** The 1-based template line that holds the gap's placeholder. */
function lineOf(spec: PuzzleSpec, id: string): number {
  const index = spec.template.split('\n').findIndex((line) => line.includes(`{{${id}}}`))
  return index + 1
}

function describe(spec: PuzzleSpec, blank: BlankDef): string {
  const line = lineOf(spec, blank.id)
  const expected = spec.expected[blank.id]
  if (expected?.kind === 'slot') {
    const n = expected.tokens.length
    return `Line ${line} needs ${n} ${n === 1 ? 'piece' : 'pieces'}.`
  }
  const answer = expected?.kind === 'text' ? (expected.accepted[0] ?? '') : ''
  return `Line ${line}: a ${answer.length}-character answer.`
}

/**
 * Pick a token with this text for a slot. A token in the bank comes first; then
 * one sitting in the slot itself; then one from another slot (fillSlot moves it).
 */
function pickToken(
  store: PuzzleStore,
  text: string,
  slotId: string,
  taken: ReadonlySet<number>,
): number | undefined {
  const { slots } = store.getSnapshot()
  const used = store.usedTokenIds()
  const own = new Set(slots[slotId] ?? [])
  const candidates = store.tokens.filter((t) => t.text === text && !taken.has(t.id))
  return (
    candidates.find((t) => !used.has(t.id)) ??
    candidates.find((t) => own.has(t.id)) ??
    candidates[0]
  )?.id
}

function fillStart(spec: PuzzleSpec, store: PuzzleStore, blank: BlankDef): void {
  const expected = spec.expected[blank.id]
  if (expected?.kind === 'text') {
    store.fillText(blank.id, (expected.accepted[0] ?? '').slice(0, 1))
  } else if (expected?.kind === 'slot') {
    const first = expected.tokens[0]
    const id = first === undefined ? undefined : pickToken(store, first, blank.id, new Set())
    store.fillSlot(blank.id, id === undefined ? [] : [id])
  }
}

/** Every gap gets its answer. Slot tokens are chosen for all slots before any move. */
function fillAll(spec: PuzzleSpec, store: PuzzleStore): void {
  const plan = new Map<string, number[]>()
  const taken = new Set<number>()
  for (const b of spec.blanks) {
    const expected = spec.expected[b.id]
    if (expected?.kind !== 'slot') continue
    const ids: number[] = []
    for (const text of expected.tokens) {
      const id = store.tokens.find((t) => t.text === text && !taken.has(t.id))?.id
      if (id === undefined) continue
      taken.add(id)
      ids.push(id)
    }
    plan.set(b.id, ids)
  }
  for (const b of spec.blanks) {
    const expected = spec.expected[b.id]
    if (expected?.kind === 'text') store.fillText(b.id, expected.accepted[0] ?? '')
    else if (expected?.kind === 'slot') store.fillSlot(b.id, plan.get(b.id) ?? [])
  }
}

/** The hint after `used` hints, or null once all three are spent. */
export function nextHint(spec: PuzzleSpec, store: PuzzleStore, used: number): Hint | null {
  if (used >= 3) return null
  const level = (used + 1) as HintLevel
  const target = spec.blanks.find((b) => !isGapRight(spec, store, b.id)) ?? null

  if (level === 3) {
    return {
      level,
      targetId: target?.id ?? null,
      message: 'Every gap now holds the answer. Press Check.',
      apply: (s) => fillAll(spec, s),
    }
  }
  if (!target) {
    return { level, targetId: null, message: ALL_RIGHT_MESSAGE, apply: (s) => s.setHinted(null) }
  }
  if (level === 1) {
    return {
      level,
      targetId: target.id,
      message: describe(spec, target),
      apply: (s) => s.setHinted(target.id),
    }
  }
  return {
    level,
    targetId: target.id,
    message: `Line ${lineOf(spec, target.id)}: here is how it starts.`,
    apply: (s) => {
      fillStart(spec, s, target)
      s.setHinted(target.id)
    },
  }
}

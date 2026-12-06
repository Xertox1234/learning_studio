import { describe, expect, it } from 'vitest'
import { grade } from './grade'
import { isGapRight, nextHint } from './hints'
import { PuzzleStore } from './puzzleStore'
import type { PuzzleSpec } from './types'

// Line 1 holds a typed gap, line 2 a two-piece slot. The bank has a spare `a`
// and a wrong `z`.
const spec: PuzzleSpec = {
  language: 'python',
  template: 'x = {{BLANK_1}}\nprint({{SLOT_1}})',
  blanks: [
    { id: 'BLANK_1', kind: 'text', size: 4, position: 1 },
    { id: 'SLOT_1', kind: 'slot', size: 2, position: 2 },
  ],
  tokens: [
    { id: 0, text: 'a' },
    { id: 1, text: 'b' },
    { id: 2, text: 'a' },
    { id: 3, text: 'z' },
  ],
  expected: {
    BLANK_1: { kind: 'text', accepted: ['5', 'five'] },
    SLOT_1: { kind: 'slot', tokens: ['a', 'b'] },
  },
  explanation: '',
}

function slotText(store: PuzzleStore, id: string): string[] {
  return (store.getSnapshot().slots[id] ?? []).map((t) => store.tokenText(t))
}

function noTokenTwice(store: PuzzleStore): void {
  const all = Object.values(store.getSnapshot().slots).flat()
  expect(new Set(all).size).toBe(all.length)
  expect(new Set(store.getSnapshot().history)).toEqual(new Set(all))
}

describe('nextHint', () => {
  it('level 1 rings the first wrong gap and says how long the answer is', () => {
    const store = new PuzzleStore(spec)
    const hint = nextHint(spec, store, 0)!
    expect(hint.level).toBe(1)
    expect(hint.targetId).toBe('BLANK_1')
    expect(hint.message).toBe('Line 1: a 1-character answer.')
    const before = store.getSnapshot()
    hint.apply(store)
    expect(store.getSnapshot().hinted).toBe('BLANK_1')
    expect(store.getSnapshot().text).toEqual(before.text)
    expect(store.getSnapshot().slots).toEqual(before.slots)
  })

  it('level 1 skips a gap that is already right and counts the pieces', () => {
    const store = new PuzzleStore(spec)
    store.setText('BLANK_1', 'five')
    const hint = nextHint(spec, store, 0)!
    expect(hint.targetId).toBe('SLOT_1')
    expect(hint.message).toBe('Line 2 needs 2 pieces.')
  })

  it('says "1 piece" for a one-piece slot', () => {
    const one: PuzzleSpec = {
      ...spec,
      template: 'print({{SLOT_1}})',
      blanks: [{ id: 'SLOT_1', kind: 'slot', size: 1, position: 1 }],
      expected: { SLOT_1: { kind: 'slot', tokens: ['a'] } },
    }
    expect(nextHint(one, new PuzzleStore(one), 0)!.message).toBe('Line 1 needs 1 piece.')
  })

  it('level 2 on a text gap leaves only the first character', () => {
    const store = new PuzzleStore(spec)
    store.setText('BLANK_1', 'zz')
    const hint = nextHint(spec, store, 1)!
    expect(hint.level).toBe(2)
    hint.apply(store)
    expect(store.getSnapshot().text.BLANK_1).toBe('5')
  })

  it('level 2 on a slot holding wrong and right pieces keeps only the first right one', () => {
    const store = new PuzzleStore(spec)
    store.setText('BLANK_1', '5')
    store.place(3) // z
    store.place(1) // b
    const hint = nextHint(spec, store, 1)!
    expect(hint.targetId).toBe('SLOT_1')
    hint.apply(store)
    expect(slotText(store, 'SLOT_1')).toEqual(['a'])
    expect(store.usedTokenIds().has(3)).toBe(false)
    expect(store.usedTokenIds().has(1)).toBe(false)
    noTokenTwice(store)
  })

  it('level 3 fills every gap so a check passes', () => {
    const store = new PuzzleStore(spec)
    store.place(3)
    nextHint(spec, store, 2)!.apply(store)
    expect(isGapRight(spec, store, 'BLANK_1')).toBe(true)
    expect(isGapRight(spec, store, 'SLOT_1')).toBe(true)
    expect(Object.values(grade(spec, store))).toEqual(['correct', 'correct'])
    noTokenTwice(store)
  })

  it('level 3 moves a piece out of the wrong slot instead of using it twice', () => {
    const two: PuzzleSpec = {
      language: 'python',
      template: '{{SLOT_1}}\n{{SLOT_2}}',
      blanks: [
        { id: 'SLOT_1', kind: 'slot', size: 1, position: 1 },
        { id: 'SLOT_2', kind: 'slot', size: 1, position: 2 },
      ],
      tokens: [
        { id: 0, text: 'a' },
        { id: 1, text: 'b' },
      ],
      expected: {
        SLOT_1: { kind: 'slot', tokens: ['a'] },
        SLOT_2: { kind: 'slot', tokens: ['b'] },
      },
      explanation: '',
    }
    const store = new PuzzleStore(two)
    store.place(1) // b into SLOT_1
    store.place(0) // a into SLOT_2
    nextHint(two, store, 2)!.apply(store)
    expect(slotText(store, 'SLOT_1')).toEqual(['a'])
    expect(slotText(store, 'SLOT_2')).toEqual(['b'])
    noTokenTwice(store)
    expect(Object.values(grade(two, store))).toEqual(['correct', 'correct'])
  })

  it('when every gap is right it tells the learner to check', () => {
    const store = new PuzzleStore(spec)
    store.setText('BLANK_1', '5')
    store.place(0)
    store.place(1)
    const hint = nextHint(spec, store, 0)!
    expect(hint.targetId).toBeNull()
    expect(hint.message).toBe('Everything looks right — check it.')
    const before = store.getSnapshot()
    hint.apply(store)
    expect(store.getSnapshot().slots).toEqual(before.slots)
    expect(store.getSnapshot().hinted).toBeNull()
  })

  it('gives nothing after three hints', () => {
    expect(nextHint(spec, new PuzzleStore(spec), 3)).toBeNull()
  })
})

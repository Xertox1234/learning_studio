import { describe, expect, it } from 'vitest'
import { PuzzleStore } from './puzzleStore'
import type { PuzzleSpec } from './types'

function slotSpec(size: number, tokens: string[]): PuzzleSpec {
  return {
    language: 'python',
    template: 'x = {{SLOT_1}}',
    blanks: [{ id: 'SLOT_1', kind: 'slot', size, position: 1 }],
    tokens: tokens.map((text, id) => ({ id, text })),
    expected: { SLOT_1: { kind: 'slot', tokens: tokens.slice(0, size) } },
    explanation: '',
  }
}

const textSpec: PuzzleSpec = {
  language: 'python',
  template: 'print({{BLANK_1}})',
  blanks: [{ id: 'BLANK_1', kind: 'text', size: 4, position: 1 }],
  tokens: [],
  expected: { BLANK_1: { kind: 'text', accepted: ['name'] } },
  explanation: '',
}

describe('PuzzleStore', () => {
  it('places a token in the first slot with room', () => {
    const store = new PuzzleStore(slotSpec(2, ['a', 'b', 'c']))
    expect(store.place(0)).toBe(true)
    expect(store.getSnapshot().slots.SLOT_1).toEqual([0])
  })

  it('refuses a used token and a full puzzle', () => {
    const store = new PuzzleStore(slotSpec(1, ['a', 'b']))
    expect(store.place(0)).toBe(true)
    expect(store.place(0)).toBe(false)
    expect(store.place(1)).toBe(false)
    expect(store.getSnapshot().slots.SLOT_1).toEqual([0])
  })

  it('removeLast takes back the latest token after an earlier removal and refill', () => {
    const store = new PuzzleStore(slotSpec(2, ['A', 'B', 'C']))
    store.place(0)
    store.place(1)
    store.removeAt('SLOT_1', 0)
    store.place(2)
    expect(store.getSnapshot().slots.SLOT_1).toEqual([1, 2])
    store.removeLast()
    expect(store.getSnapshot().slots.SLOT_1).toEqual([1])
  })

  it('every edit clears the marks', () => {
    const store = new PuzzleStore(textSpec)
    store.setMarks({ BLANK_1: 'incorrect' })
    store.setText('BLANK_1', 'nam')
    expect(store.getSnapshot().marks).toEqual({})

    const slots = new PuzzleStore(slotSpec(2, ['a', 'b']))
    slots.setMarks({ SLOT_1: 'incorrect' })
    slots.place(0)
    expect(slots.getSnapshot().marks).toEqual({})
    slots.setMarks({ SLOT_1: 'incorrect' })
    slots.removeAt('SLOT_1', 0)
    expect(slots.getSnapshot().marks).toEqual({})
  })

  it('locks once every mark is correct', () => {
    const store = new PuzzleStore(slotSpec(1, ['a', 'b']))
    store.place(0)
    store.setMarks({ SLOT_1: 'correct' })
    expect(store.isLocked()).toBe(true)
    const before = store.getSnapshot()
    store.removeAt('SLOT_1', 0)
    store.removeLast()
    store.reset()
    expect(store.place(1)).toBe(false)
    expect(store.getSnapshot()).toBe(before)

    const text = new PuzzleStore(textSpec)
    text.setText('BLANK_1', 'name')
    text.setMarks({ BLANK_1: 'correct' })
    text.setText('BLANK_1', 'other')
    expect(text.getSnapshot().text.BLANK_1).toBe('name')
  })

  it('is not complete while a text blank holds only whitespace', () => {
    const store = new PuzzleStore(textSpec)
    store.setText('BLANK_1', '   ')
    expect(store.isComplete()).toBe(false)
    store.setText('BLANK_1', 'n')
    expect(store.isComplete()).toBe(true)
  })

  it('notifies subscribers and stops after unsubscribe', () => {
    const store = new PuzzleStore(textSpec)
    let calls = 0
    const off = store.subscribe(() => calls++)
    store.setText('BLANK_1', 'a')
    off()
    store.setText('BLANK_1', 'b')
    expect(calls).toBe(1)
  })
})

describe('PuzzleStore hint support', () => {
  it('fillSlot swaps a slot for the given tokens and returns the old ones to the bank', () => {
    const store = new PuzzleStore(slotSpec(2, ['a', 'b', 'c']))
    store.place(0)
    store.place(1)
    store.fillSlot('SLOT_1', [2])
    const { slots, history } = store.getSnapshot()
    expect(slots.SLOT_1).toEqual([2])
    expect(store.usedTokenIds()).toEqual(new Set([2]))
    expect(history).toEqual([2])
  })

  it('fillText replaces the text and clears the marks', () => {
    const store = new PuzzleStore(textSpec)
    store.setText('BLANK_1', 'zz')
    store.setMarks({ BLANK_1: 'incorrect' })
    store.fillText('BLANK_1', 'n')
    expect(store.getSnapshot().text.BLANK_1).toBe('n')
    expect(store.getSnapshot().marks).toEqual({})
  })

  it('setHinted is cleared by the next edit and by reset', () => {
    const store = new PuzzleStore(textSpec)
    store.setHinted('BLANK_1')
    expect(store.getSnapshot().hinted).toBe('BLANK_1')
    store.setText('BLANK_1', 'n')
    expect(store.getSnapshot().hinted).toBeNull()
    store.setHinted('BLANK_1')
    store.reset()
    expect(store.getSnapshot().hinted).toBeNull()
  })
})

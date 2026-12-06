import { describe, expect, it } from 'vitest'
import { grade } from './grade'
import { PuzzleStore } from './puzzleStore'
import type { PuzzleSpec } from './types'

function textStore(accepted: string[], answer: string): [PuzzleSpec, PuzzleStore] {
  const spec: PuzzleSpec = {
    language: 'python',
    template: 'print({{BLANK_1}})',
    blanks: [{ id: 'BLANK_1', kind: 'text', size: 4, position: 1 }],
    tokens: [],
    expected: { BLANK_1: { kind: 'text', accepted } },
    explanation: '',
  }
  const store = new PuzzleStore(spec)
  store.setText('BLANK_1', answer)
  return [spec, store]
}

function slotStore(expected: string[], tokens: string[]): [PuzzleSpec, PuzzleStore] {
  const spec: PuzzleSpec = {
    language: 'python',
    template: 'for {{SLOT_1}}:',
    blanks: [{ id: 'SLOT_1', kind: 'slot', size: expected.length, position: 1 }],
    tokens: tokens.map((text, id) => ({ id, text })),
    expected: { SLOT_1: { kind: 'slot', tokens: expected } },
    explanation: '',
  }
  return [spec, new PuzzleStore(spec)]
}

describe('grade', () => {
  it('trims the answer before comparing', () => {
    expect(grade(...textStore(['name'], '  name '))).toEqual({ BLANK_1: 'correct' })
  })

  it('is case-sensitive', () => {
    expect(grade(...textStore(['name'], 'Name'))).toEqual({ BLANK_1: 'incorrect' })
  })

  it('accepts an alternative', () => {
    expect(grade(...textStore(['name', 'n'], 'n'))).toEqual({ BLANK_1: 'correct' })
  })

  it('compares slot tokens in order', () => {
    const want = ['i', ' in ', 'range(3)']
    const [spec, store] = slotStore(want, ['i', ' in ', 'range(2)', 'range(3)'])
    store.place(0)
    store.place(1)
    store.place(2)
    expect(grade(spec, store)).toEqual({ SLOT_1: 'incorrect' })
    store.removeLast()
    store.place(3)
    expect(grade(spec, store)).toEqual({ SLOT_1: 'correct' })
  })

  it('treats tokens with the same text as interchangeable', () => {
    for (const id of [0, 1]) {
      const [spec, store] = slotStore(['def'], ['def', 'def'])
      store.place(id)
      expect(grade(spec, store)).toEqual({ SLOT_1: 'correct' })
    }
  })

  it('marks an empty slot incorrect', () => {
    const [spec, store] = slotStore(['def'], ['def'])
    expect(grade(spec, store)).toEqual({ SLOT_1: 'incorrect' })
  })
})

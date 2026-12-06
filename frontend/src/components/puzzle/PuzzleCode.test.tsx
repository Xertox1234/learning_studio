import { beforeAll, describe, expect, it } from 'vitest'
import { act, fireEvent, render, screen } from '@testing-library/react'
import PuzzleCode from './PuzzleCode'
import { fromFillBlankBlock, fromTapBuildBlock } from './parse'
import { PuzzleStore } from './puzzleStore'
import type { ParseResult, PuzzleSpec } from './types'

// jsdom has no layout. CodeMirror measures text with these; empty rects are enough.
beforeAll(() => {
  const emptyRect = (): DOMRect => new DOMRect(0, 0, 0, 0)
  const emptyList = (): DOMRectList =>
    Object.assign([], { item: () => null }) as unknown as DOMRectList
  Range.prototype.getClientRects ??= emptyList
  Range.prototype.getBoundingClientRect ??= emptyRect
})

function spec(r: ParseResult): PuzzleSpec {
  if (!r.ok) throw new Error(r.error)
  return r.spec
}

const greet = spec(
  fromFillBlankBlock({
    language: 'python',
    template: 'def greet(name):\n    return "Hello, " + {{BLANK_1}}',
    solutions: { '1': 'name' },
  }),
)

describe('PuzzleCode', () => {
  it('renders a labelled field that keeps its element while typing and on theme change', () => {
    const store = new PuzzleStore(greet)
    const noop = () => {}
    const { rerender } = render(<PuzzleCode spec={greet} store={store} isDark={false} onEnter={noop} />)

    const field = screen.getByRole('textbox', { name: 'Blank 1 of 1' }) as HTMLInputElement
    fireEvent.input(field, { target: { value: 'nam' } })
    expect(screen.getByRole('textbox', { name: 'Blank 1 of 1' })).toBe(field)
    expect(store.getSnapshot().text.BLANK_1).toBe('nam')

    rerender(<PuzzleCode spec={greet} store={store} isDark={true} onEnter={noop} />)
    expect(screen.getByRole('textbox', { name: 'Blank 1 of 1' })).toBe(field)
    expect(field.value).toBe('nam')
  })

  it('makes the field read-only once the answer is locked', () => {
    const store = new PuzzleStore(greet)
    render(<PuzzleCode spec={greet} store={store} isDark={false} onEnter={() => {}} />)
    const field = screen.getByRole('textbox', { name: 'Blank 1 of 1' }) as HTMLInputElement
    expect(field.readOnly).toBe(false)
    act(() => {
      store.setText('BLANK_1', 'name')
      store.setMarks({ BLANK_1: 'correct' })
    })
    expect(field.readOnly).toBe(true)
  })

  it('rings the gap a hint points at until the next edit', () => {
    const store = new PuzzleStore(greet)
    render(<PuzzleCode spec={greet} store={store} isDark={false} onEnter={() => {}} />)
    const field = screen.getByRole('textbox', { name: 'Blank 1 of 1' })
    act(() => store.setHinted('BLANK_1'))
    expect(field.classList.contains('pz-hinted')).toBe(true)
    expect(document.activeElement).toBe(field)
    fireEvent.input(field, { target: { value: 'n' } })
    expect(field.classList.contains('pz-hinted')).toBe(false)
  })

  it('calls onEnter when Enter is pressed in a field', () => {
    const store = new PuzzleStore(greet)
    let entered = 0
    render(<PuzzleCode spec={greet} store={store} isDark={false} onEnter={() => entered++} />)
    fireEvent.keyDown(screen.getByRole('textbox', { name: 'Blank 1 of 1' }), { key: 'Enter' })
    expect(entered).toBe(1)
  })

  it('shows placed tokens as removable chips in the slot', () => {
    const loop = spec(
      fromTapBuildBlock({
        template: 'for {{SLOT_1}}:\n    print(i)',
        solutions: { '1': ['i', ' in ', 'range(3)'] },
      }),
    )
    const store = new PuzzleStore(loop)
    render(<PuzzleCode spec={loop} store={store} isDark={false} onEnter={() => {}} />)
    const slot = screen.getByRole('group', { name: 'Slot 1: empty' })
    const i = loop.tokens.find((t) => t.text === 'i')!
    act(() => {
      store.place(i.id)
    })
    expect(screen.getByRole('group', { name: 'Slot 1: i, 2 more' })).toBe(slot)
    fireEvent.click(screen.getByRole('button', { name: 'Remove i' }))
    expect(store.getSnapshot().slots.SLOT_1).toEqual([])
  })
})

import { beforeAll, describe, expect, it } from 'vitest'
import { act, fireEvent, render, renderHook, screen } from '@testing-library/react'
import PuzzleCard from './PuzzleCard'
import ResultPreview from './ResultPreview'
import { usePuzzle } from './usePuzzle'
import { fromFillBlankBlock, fromTapBuildBlock } from './parse'
import { PuzzleStore } from './puzzleStore'
import type { ParseResult, PuzzleSpec } from './types'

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

const loop = spec(
  fromTapBuildBlock({
    template: 'for {{SLOT_1}}:\n    print(i)',
    solutions: { '1': ['i', ' in ', 'range(3)'] },
    distractors: ['range(2)'],
  }),
)

const SAMPLE = '<h1>Heading</h1><p>A paragraph with <a href="#">a link</a>.</p><button>Button</button>'

function Card({ s }: { s: PuzzleSpec }) {
  const puzzle = usePuzzle(s)
  return <PuzzleCard puzzle={puzzle} spec={s} isDark={false} onEnter={() => {}} />
}

describe('PuzzleCard', () => {
  it('places a tapped token in the slot and keeps focus on the used token', () => {
    render(<Card s={loop} />)
    const token = screen.getByRole('button', { name: 'Place i' })
    token.focus()
    fireEvent.click(token)
    expect(screen.getByRole('button', { name: 'Remove i' })).toBeTruthy()
    expect(token.getAttribute('aria-disabled')).toBe('true')
    expect(document.activeElement).toBe(token)
  })

  it('Remove takes back the latest token and Reset clears all', () => {
    render(<Card s={loop} />)
    fireEvent.click(screen.getByRole('button', { name: 'Place i' }))
    fireEvent.click(screen.getByRole('button', { name: 'Place in' }))
    fireEvent.click(screen.getByRole('button', { name: 'Remove last piece' }))
    expect(screen.queryByRole('button', { name: 'Remove in' })).toBeNull()
    expect(screen.getByRole('button', { name: 'Remove i' })).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Reset' }))
    expect(screen.queryByRole('button', { name: 'Remove i' })).toBeNull()
  })
})

describe('PuzzleCard keyboard', () => {
  it('Backspace outside the card leaves the pieces alone', () => {
    render(
      <>
        <button type="button">Elsewhere</button>
        <Card s={loop} />
      </>,
    )
    fireEvent.click(screen.getByRole('button', { name: 'Place i' }))
    const elsewhere = screen.getByRole('button', { name: 'Elsewhere' })
    elsewhere.focus()
    fireEvent.keyDown(elsewhere, { key: 'Backspace' })
    expect(screen.getByRole('button', { name: 'Remove i' })).toBeTruthy()
  })

  it('Backspace on a chip removes the last piece and keeps focus in the slot', () => {
    render(<Card s={loop} />)
    fireEvent.click(screen.getByRole('button', { name: 'Place i' }))
    fireEvent.click(screen.getByRole('button', { name: 'Place in' }))
    const chip = screen.getByRole('button', { name: 'Remove i' })
    chip.focus()
    fireEvent.keyDown(chip, { key: 'Backspace' })
    expect(screen.queryByRole('button', { name: 'Remove in' })).toBeNull()
    const slot = screen.getByRole('group', { name: /^Slot 1/ })
    expect(slot.contains(document.activeElement)).toBe(true)
  })
})

describe('usePuzzle', () => {
  it('keeps the answers when given an equal spec in a new object', () => {
    const make = () =>
      spec(fromFillBlankBlock({ template: 'x = {{BLANK_1}}', solutions: { '1': 'a' } }))
    const { result, rerender } = renderHook(({ s }) => usePuzzle(s), {
      initialProps: { s: make() },
    })
    act(() => result.current.store.setText('BLANK_1', 'a'))
    rerender({ s: make() })
    expect(result.current.store.getSnapshot().text.BLANK_1).toBe('a')
  })

  it('check() marks the blanks and returns results keyed by the bare number', () => {
    const s = spec(
      fromFillBlankBlock({ template: '{{BLANK_1}} {{BLANK_2}}', solutions: { '1': 'a', '2': 'b' } }),
    )
    const { result } = renderHook(() => usePuzzle(s))
    expect(result.current.status).toBe('answering')
    expect(result.current.complete).toBe(false)
    act(() => {
      result.current.store.setText('BLANK_1', 'a')
      result.current.store.setText('BLANK_2', 'x')
    })
    expect(result.current.complete).toBe(true)
    let results: Record<string, boolean> = {}
    act(() => {
      results = result.current.check()
    })
    expect(results).toEqual({ '1': true, '2': false })
    expect(result.current.status).toBe('incorrect')
    act(() => {
      result.current.store.setText('BLANK_2', 'b')
    })
    expect(result.current.status).toBe('answering')
    act(() => {
      result.current.check()
    })
    expect(result.current.status).toBe('correct')
  })
})

describe('ResultPreview', () => {
  it('shows CSS applied to the sample document in a sandboxed iframe', () => {
    const s = spec(
      fromFillBlankBlock({ language: 'css', template: 'h1 { color: {{BLANK_1}}; }', solutions: { '1': 'red' } }),
    )
    const store = new PuzzleStore(s)
    store.setText('BLANK_1', 'red')
    store.setMarks({ BLANK_1: 'correct' })
    const { container } = render(<ResultPreview spec={s} store={store} />)
    const frame = container.querySelector('iframe')!
    expect(frame.getAttribute('sandbox')).toBe('')
    const doc = frame.getAttribute('srcdoc') ?? ''
    expect(doc).toContain('h1 { color: red; }')
    expect(doc).toContain(SAMPLE)
  })

  it('shows the filled HTML, keeping a $ in an answer literal', () => {
    const s = spec(
      fromFillBlankBlock({ language: 'html', template: '<p>{{BLANK_1}}</p>', solutions: { '1': "$& $1 $'" } }),
    )
    const store = new PuzzleStore(s)
    store.setText('BLANK_1', "$& $1 $'")
    const { container } = render(<ResultPreview spec={s} store={store} />)
    expect(container.querySelector('iframe')!.getAttribute('srcdoc')).toContain("<p>$& $1 $'</p>")
  })

  it('renders nothing for Python', () => {
    const s = spec(fromFillBlankBlock({ template: 'x = {{BLANK_1}}', solutions: { '1': '1' } }))
    const { container } = render(<ResultPreview spec={s} store={new PuzzleStore(s)} />)
    expect(container.innerHTML).toBe('')
  })
})

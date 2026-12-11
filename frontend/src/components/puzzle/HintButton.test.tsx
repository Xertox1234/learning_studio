import { beforeAll, describe, expect, it, vi } from 'vitest'
import { act, fireEvent, render, screen } from '@testing-library/react'
import HintButton from './HintButton'
import { hintLabel } from './hintLabel'
import PuzzleCard from './PuzzleCard'
import { fromFillBlankBlock } from './parse'
import type { ParseResult, PuzzleSpec } from './types'
import { usePuzzle } from './usePuzzle'

vi.mock('../../utils/api', () => ({ api: { post: vi.fn(() => Promise.resolve()) } }))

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

const greet = spec(fromFillBlankBlock({ template: 'print({{BLANK_1}})', solutions: { '1': 'name' } }))

function Harness() {
  const puzzle = usePuzzle(greet)
  return (
    <>
      <PuzzleCard puzzle={puzzle} spec={greet} isDark={false} onEnter={() => {}} />
      <HintButton puzzle={puzzle} />
    </>
  )
}

const hintButton = () => screen.queryByRole('button', { name: /^(Hint|Show answer)/ })

describe('HintButton', () => {
  it('counts down and disappears after the answer is shown', () => {
    render(<Harness />)
    expect(hintButton()?.textContent).toContain('Hint · 3 left')
    fireEvent.click(hintButton()!)
    expect(hintButton()?.textContent).toContain('Hint · 2 left')
    fireEvent.click(hintButton()!)
    expect(hintButton()?.textContent).toContain('Show answer')
    fireEvent.click(hintButton()!)
    expect(hintButton()).toBeNull()
  })

  it('H on the page uses a hint', () => {
    render(<Harness />)
    act(() => {
      fireEvent.keyDown(document.body, { key: 'h' })
    })
    expect(hintButton()?.textContent).toContain('Hint · 2 left')
  })

  it('H typed into a blank is just a letter', () => {
    render(<Harness />)
    const field = screen.getByRole('textbox', { name: 'Blank 1 of 1' })
    fireEvent.keyDown(field, { key: 'h' })
    fireEvent.input(field, { target: { value: 'h' } })
    expect((field as HTMLInputElement).value).toBe('h')
    expect(hintButton()?.textContent).toContain('Hint · 3 left')
  })

  it('holding H down uses one hint, not all of them', () => {
    render(<Harness />)
    fireEvent.keyDown(document.body, { key: 'h' })
    fireEvent.keyDown(document.body, { key: 'h', repeat: true })
    fireEvent.keyDown(document.body, { key: 'h', repeat: true })
    expect(hintButton()?.textContent).toContain('Hint · 2 left')
  })

  it('exports its label, so the hints panel names the next hint the same way', () => {
    expect(hintLabel(3)).toBe('Hint · 3 left')
    expect(hintLabel(2)).toBe('Hint · 2 left')
    expect(hintLabel(1)).toBe('Show answer')
  })

  it('Ctrl+H does nothing', () => {
    render(<Harness />)
    fireEvent.keyDown(document.body, { key: 'h', ctrlKey: true })
    expect(hintButton()?.textContent).toContain('Hint · 3 left')
  })
})

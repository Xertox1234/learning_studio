import { describe, expect, it } from 'vitest'
import { act, fireEvent, render, screen } from '@testing-library/react'
import TokenBank from './TokenBank'
import { PuzzleStore } from './puzzleStore'
import { fromTapBuildBlock } from './parse'
import type { PuzzleSpec } from './types'

function makeStore(): { store: PuzzleStore; spec: PuzzleSpec } {
  const r = fromTapBuildBlock({
    template: 'for {{SLOT_1}}:\n    print(i)',
    solutions: { '1': ['i', ' in ', 'range(3)'] },
    distractors: ['range(2)'],
  })
  if (!r.ok) throw new Error(r.error)
  return { store: new PuzzleStore(r.spec), spec: r.spec }
}

const PLACE = /^Place /

describe('TokenBank', () => {
  it('labels the bank Pieces', () => {
    const { store } = makeStore()
    render(<TokenBank store={store} locked={false} />)
    const label = screen.getByText('Pieces')
    expect(label.id).toBeTruthy()
    expect(screen.getByRole('group').getAttribute('aria-labelledby')).toBe(label.id)
  })

  it('tried pieces carry a tag', () => {
    const { store, spec } = makeStore()
    const t = spec.tokens.find((x) => x.text.trim() === 'range(2)')!
    store.place(t.id)
    store.setMarks({ [spec.blanks[0].id]: 'incorrect' })
    store.returnIncorrect()
    render(<TokenBank store={store} locked={false} />)
    const btn = screen.getByRole('button', { name: 'Place range(2) (already tried)' })
    expect(btn.textContent).toContain('tried')
  })

  it('number keys place the Nth available piece', () => {
    const { store, spec } = makeStore()
    const order = spec.tokens.map((t) => t.text.trim())
    render(<TokenBank store={store} locked={false} shortcuts />)
    fireEvent.keyDown(window, { key: '2' })
    const second = order[1]
    expect(store.usedTokenIds().has(spec.tokens[1].id)).toBe(true)
    // The placed piece is skipped: now "2" is the third token.
    fireEvent.keyDown(window, { key: '2' })
    expect(store.usedTokenIds().has(spec.tokens[2].id)).toBe(true)
    expect(screen.getByRole('button', { name: `${second} (placed)` })).toBeTruthy()
    const first = screen.getByRole('button', { name: `Place ${order[0]}` })
    expect(first.getAttribute('aria-keyshortcuts')).toBe('1')
  })

  it('digit keys type into a text blank', () => {
    const { store } = makeStore()
    render(
      <div>
        <input className="pz-field" aria-label="blank" />
        <TokenBank store={store} locked={false} shortcuts />
      </div>,
    )
    const input = screen.getByLabelText('blank')
    input.focus()
    fireEvent.keyDown(input, { key: '1' })
    expect(store.usedTokenIds().size).toBe(0)
  })

  it('does nothing without shortcuts and shows no badges or legend', () => {
    const { store } = makeStore()
    const { container } = render(<TokenBank store={store} locked={false} />)
    fireEvent.keyDown(window, { key: '1' })
    expect(store.usedTokenIds().size).toBe(0)
    expect(container.querySelector('.pz-key')).toBeNull()
    expect(container.querySelector('.pz-keys')).toBeNull()
    expect(screen.getAllByRole('button', { name: PLACE })[0].hasAttribute('aria-keyshortcuts')).toBe(false)
  })

  it('does nothing while locked', () => {
    const { store } = makeStore()
    const { container } = render(<TokenBank store={store} locked shortcuts />)
    fireEvent.keyDown(window, { key: '1' })
    expect(store.usedTokenIds().size).toBe(0)
    expect(container.querySelector('.pz-key')).toBeNull()
  })

  it('ignores a held key and modifiers', () => {
    const { store } = makeStore()
    render(<TokenBank store={store} locked={false} shortcuts />)
    fireEvent.keyDown(window, { key: '1', repeat: true })
    fireEvent.keyDown(window, { key: '1', metaKey: true })
    expect(store.usedTokenIds().size).toBe(0)
  })

  it('legend changes while typing', () => {
    const { store } = makeStore()
    render(
      <div>
        <input className="pz-field" aria-label="blank" />
        <TokenBank store={store} locked={false} shortcuts />
      </div>,
    )
    expect(
      screen.getByText('Press 1 to 4 to fill the next gap, Backspace to take the last piece back, H for a hint.'),
    ).toBeTruthy()
    act(() => screen.getByLabelText('blank').focus())
    expect(screen.getByText('Typing · Esc to go back to pieces')).toBeTruthy()
    act(() => screen.getByLabelText('blank').blur())
    expect(screen.queryByText('Typing · Esc to go back to pieces')).toBeNull()
  })

  it('touch hint names the armed piece', () => {
    const { store, spec } = makeStore()
    store.place(spec.tokens.find((t) => t.text.trim() === 'i')!.id)
    render(<TokenBank store={store} locked={false} />)
    act(() => store.arm(spec.blanks[0].id, 0))
    const status = screen.getByRole('status')
    expect(status.textContent).toBe('Tap i again to take it out')
    expect(status.querySelector('code')?.textContent).toBe('i')
  })
})

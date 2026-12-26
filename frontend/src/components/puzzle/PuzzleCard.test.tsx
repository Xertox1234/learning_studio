import { beforeAll, describe, expect, it, vi } from 'vitest'
import { act, fireEvent, render, renderHook, screen } from '@testing-library/react'
import PuzzleCard from './PuzzleCard'
import ResultPreview from './ResultPreview'
import { usePuzzle } from './usePuzzle'
import { fromFillBlankBlock, fromTapBuildBlock } from './parse'
import { PuzzleStore } from './puzzleStore'
import type { PuzzleState } from './puzzleStore'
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

function ShortcutCard({ s }: { s: PuzzleSpec }) {
  const puzzle = usePuzzle(s)
  return <PuzzleCard puzzle={puzzle} spec={s} isDark={false} onEnter={() => {}} shortcuts />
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

  it('Backspace takes back the latest token and Start over clears all', () => {
    render(<Card s={loop} />)
    fireEvent.click(screen.getByRole('button', { name: 'Place i' }))
    fireEvent.click(screen.getByRole('button', { name: 'Place in' }))
    const chip = screen.getByRole('button', { name: 'Remove in' })
    fireEvent.keyDown(chip, { key: 'Backspace' })
    expect(screen.queryByRole('button', { name: 'Remove in' })).toBeNull()
    expect(screen.getByRole('button', { name: 'Remove i' })).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Start over' }))
    expect(screen.queryByRole('button', { name: 'Remove i' })).toBeNull()
  })
})

function CheckCard({ s, onStartOver }: { s: PuzzleSpec; onStartOver?: (before: PuzzleState) => void }) {
  const puzzle = usePuzzle(s)
  return (
    <>
      <PuzzleCard puzzle={puzzle} spec={s} isDark={false} onEnter={() => {}} onStartOver={onStartOver} />
      <button type="button" onClick={() => puzzle.check()}>
        Check
      </button>
    </>
  )
}

describe('PuzzleCard file bar', () => {
  it('names no file for HTML, as the puzzle can be on any page of a site', () => {
    const page = fromFillBlankBlock({ language: 'html', template: '<p>{{BLANK_1}}</p>', solutions: { '1': 'Hi' } })
    render(<Card s={spec(page)} />)
    expect(screen.getByText('HTML').className).toBe('pz-file')
    expect(screen.queryByText('index.html')).toBeNull()
  })

  it('Start over sits in the file bar', () => {
    render(<Card s={loop} />)
    const bar = screen.getByText('main.py').parentElement!
    expect(bar.contains(screen.getByRole('button', { name: 'Start over' }))).toBe(true)
    expect(screen.queryByRole('button', { name: 'Remove last piece' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Reset' })).toBeNull()
  })

  it('Start over is disabled when empty and after correct', () => {
    render(<CheckCard s={loop} />)
    const startOver = screen.getByRole('button', { name: 'Start over' }) as HTMLButtonElement
    expect(startOver.disabled).toBe(true)
    fireEvent.click(screen.getByRole('button', { name: 'Place i' }))
    expect(startOver.disabled).toBe(false)
    fireEvent.click(screen.getByRole('button', { name: 'Place in' }))
    fireEvent.click(screen.getByRole('button', { name: 'Place range(3)' }))
    fireEvent.click(screen.getByRole('button', { name: 'Check' }))
    expect(startOver.disabled).toBe(true)
  })

  it('focus on Start over moves to the first piece still in the bank', () => {
    render(<Card s={loop} />)
    fireEvent.click(screen.getByRole('button', { name: 'Place i' }))
    const startOver = screen.getByRole('button', { name: 'Start over' })
    startOver.focus()
    fireEvent.click(startOver)
    const active = document.activeElement as HTMLElement
    expect(active.classList.contains('pz-token')).toBe(true)
    expect(active.getAttribute('aria-disabled')).toBe('false')
  })

  it('focus elsewhere stays put on Start over', () => {
    render(<Card s={loop} />)
    const piece = screen.getByRole('button', { name: 'Place i' })
    piece.focus()
    fireEvent.click(piece)
    fireEvent.click(screen.getByRole('button', { name: 'Start over' }))
    expect(document.activeElement).toBe(piece)
  })

  it('Start over reports the state before', () => {
    const onStartOver = vi.fn()
    render(<CheckCard s={loop} onStartOver={onStartOver} />)
    fireEvent.click(screen.getByRole('button', { name: 'Place i' }))
    fireEvent.click(screen.getByRole('button', { name: 'Place in' }))
    fireEvent.click(screen.getByRole('button', { name: 'Start over' }))
    expect(onStartOver).toHaveBeenCalledTimes(1)
    const before = onStartOver.mock.calls[0][0] as PuzzleState
    const ids = ['i', ' in '].map((t) => loop.tokens.find((k) => k.text === t)!.id)
    expect(before.slots.SLOT_1).toEqual(ids)
    expect(screen.queryByRole('button', { name: 'Remove i' })).toBeNull()
  })
})

describe('PuzzleCard output strip', () => {
  it('output strip shows expected output', () => {
    const { container } = render(<Card s={{ ...loop, expectedOutput: '3' }} />)
    expect(screen.getByText('It should print')).toBeTruthy()
    expect(container.querySelector('pre')!.textContent).toBe('3')
  })

  it('shows no output strip without expected output', () => {
    const { container } = render(<Card s={loop} />)
    expect(screen.queryByText('It should print')).toBeNull()
    expect(container.querySelector('pre')).toBeNull()
  })

  it('output strip shows text literally', () => {
    const { container } = render(<Card s={{ ...loop, expectedOutput: '<b>x</b>' }} />)
    const pre = container.querySelector('pre')!
    expect(pre.textContent).toBe('<b>x</b>')
    expect(pre.querySelector('b')).toBeNull()
  })
})

describe('PuzzleCard live preview', () => {
  const page = spec(
    fromFillBlankBlock({ language: 'html', template: '<p>Soup {{BLANK_1}} bread</p>', solutions: { '1': 'and' } }),
  )
  const type = (value: string) => {
    const field = document.querySelector<HTMLInputElement>('.pz-field')!
    field.value = value
    fireEvent.input(field)
  }
  const frame = () => document.querySelector('iframe')!
  const srcdoc = () => frame().getAttribute('srcdoc') ?? ''

  it('shows the HTML preview before any answer, with gaps empty', () => {
    render(<Card s={page} />)
    expect(srcdoc()).toContain('<p>Soup  bread</p>')
    expect(screen.getByText('Your page')).toBeTruthy()
    expect(frame().getAttribute('title')).toBe('Your page so far')
  })

  it('updates the preview as the learner types', () => {
    render(<Card s={page} />)
    type('an')
    expect(srcdoc()).toContain('<p>Soup an bread</p>')
    type('and')
    expect(srcdoc()).toContain('<p>Soup and bread</p>')
  })

  it('labels the preview Result once correct', () => {
    render(<CheckCard s={page} />)
    type('and')
    expect(screen.getByText('Your page')).toBeTruthy()
    expect(screen.queryByText('Result')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Check' }))
    expect(screen.getByText('Result')).toBeTruthy()
    expect(screen.queryByText('Your page')).toBeNull()
    expect(frame().getAttribute('title')).toBe('Result of your HTML')
  })

  it('keeps the iframe sandbox empty', () => {
    render(<CheckCard s={page} />)
    expect(frame().getAttribute('sandbox')).toBe('')
    type('<script>alert(1)</script>')
    expect(frame().getAttribute('sandbox')).toBe('')
    type('and')
    fireEvent.click(screen.getByRole('button', { name: 'Check' }))
    expect(frame().getAttribute('sandbox')).toBe('')
  })

  it('shows no preview for Python', () => {
    render(<Card s={loop} />)
    expect(document.querySelector('iframe')).toBeNull()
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
    const { container } = render(<ResultPreview spec={s} store={store} solved />)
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
    const { container } = render(<ResultPreview spec={s} store={store} solved={false} />)
    expect(container.querySelector('iframe')!.getAttribute('srcdoc')).toContain("<p>$& $1 $'</p>")
  })

  it('marks a page with more below on html, leaving the learner markup last and the sandbox empty', () => {
    const template = '<h1>Garden{{BLANK_1}}'
    const s = spec(fromFillBlankBlock({ language: 'html', template, solutions: { '1': '</h1>' } }))
    const { container } = render(<ResultPreview spec={s} store={new PuzzleStore(s)} solved={false} />)
    const frame = container.querySelector('iframe')!
    expect(frame.getAttribute('sandbox')).toBe('')
    const doc = frame.getAttribute('srcdoc') ?? ''
    expect(doc).toContain('animation-timeline:scroll(root)')
    expect(doc).toContain('content:"\\2193"/""')
    // Nothing after the learner's markup, where an unclosed tag would swallow it.
    expect(doc.endsWith('</style><h1>Garden')).toBe(true)
  })

  it('leaves out the white strip on a page that sets its own background', () => {
    const doc = (template: string) => {
      const s = spec(fromFillBlankBlock({ language: 'css', template, solutions: { '1': 'red' } }))
      const { container } = render(<ResultPreview spec={s} store={new PuzzleStore(s)} solved={false} />)
      return container.querySelector('iframe')!.getAttribute('srcdoc')
    }
    expect(doc('h1 { color: {{BLANK_1}}; }')).toContain('html::after')
    expect(doc('body { background: {{BLANK_1}}; }')).not.toContain('html::after')
  })

  it('looks for pictures among the lesson pictures, only on a page that has one', () => {
    const doc = (template: string) => {
      const s = spec(fromFillBlankBlock({ language: 'html', template, solutions: { '1': 'tree' } }))
      const { container } = render(<ResultPreview spec={s} store={new PuzzleStore(s)} solved={false} />)
      const frame = container.querySelector('iframe')!
      expect(frame.getAttribute('sandbox')).toBe('')
      return frame.getAttribute('srcdoc') ?? ''
    }
    expect(doc('<img src="{{BLANK_1}}.jpg">')).toContain('<base href="/lesson-pictures/"><img src=".jpg">')
    expect(doc('<a href="#soup">{{BLANK_1}}</a>')).not.toContain('<base')
  })

  it('makes room for a picture once the page is finished, not before', () => {
    const tall = (template: string, solved: boolean) => {
      const s = spec(fromFillBlankBlock({ language: 'html', template, solutions: { '1': 'tree' } }))
      const { container } = render(<ResultPreview spec={s} store={new PuzzleStore(s)} solved={solved} />)
      return container.querySelector('.pz-preview')!.classList.contains('pz-preview-tall')
    }
    expect(tall('<img src="{{BLANK_1}}.jpg">', true)).toBe(true)
    expect(tall('<img src="{{BLANK_1}}.jpg">', false)).toBe(false)
    expect(tall('<p>{{BLANK_1}}</p>', true)).toBe(false)
  })

  it('renders nothing for Python', () => {
    const s = spec(fromFillBlankBlock({ template: 'x = {{BLANK_1}}', solutions: { '1': '1' } }))
    const { container } = render(<ResultPreview spec={s} store={new PuzzleStore(s)} solved={false} />)
    expect(container.innerHTML).toBe('')
  })

  describe('shortcuts', () => {
    const mixed: PuzzleSpec = {
      ...loop,
      template: '{{BLANK_1}}\nfor {{SLOT_2}}:\n    print(i)',
      blanks: [{ id: 'BLANK_1', kind: 'text', size: 4, position: 1 }, { ...loop.blanks[0], position: 2 }],
      expected: { ...loop.expected, BLANK_1: { kind: 'text', accepted: ['x'] } },
    }

    it('Esc in a typed gap focuses the first available piece', () => {
      render(<ShortcutCard s={mixed} />)
      fireEvent.click(screen.getAllByRole('button', { name: /^Place / })[0])
      const field = document.querySelector<HTMLInputElement>('.pz-field')!
      field.focus()
      fireEvent.keyDown(field, { key: 'Escape' })
      const second = screen.getAllByRole('button', { name: /^Place / })[0]
      expect(document.activeElement).toBe(second)
    })

    it('the legend only switches for the card whose gap has focus', () => {
      render(
        <>
          <ShortcutCard s={mixed} />
          <ShortcutCard s={mixed} />
        </>,
      )
      const fields = document.querySelectorAll<HTMLInputElement>('.pz-field')
      act(() => fields[1].focus())
      const legends = Array.from(document.querySelectorAll('.pz-keys')).map((n) => n.textContent)
      expect(legends[0]).toMatch(/^Press 1 to/)
      expect(legends[1]).toBe('Typing · Esc to go back to pieces')
    })

    it('Esc does nothing without shortcuts', () => {
      const { unmount } = render(<Card s={mixed} />)
      const field = document.querySelector<HTMLInputElement>('.pz-field')!
      field.focus()
      fireEvent.keyDown(field, { key: 'Escape' })
      expect(document.activeElement).toBe(field)
      unmount()
    })
  })
})

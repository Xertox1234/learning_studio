import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import { act, fireEvent, render, screen } from '@testing-library/react'
import { language } from '@codemirror/language'
import { EditorView } from '@codemirror/view'
import PuzzleCode from './PuzzleCode'
import { fromFillBlankBlock, fromTapBuildBlock } from './parse'
import { grade } from './grade'
import { leadingColumns } from './hangingIndent'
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

  it('wraps long lines, so no gap sits past the edge of a narrow screen', () => {
    const store = new PuzzleStore(greet)
    const { container } = render(<PuzzleCode spec={greet} store={store} onEnter={() => {}} />)
    expect(container.querySelector('.cm-content')?.classList.contains('cm-lineWrapping')).toBe(true)
  })

  it('starts the later rows of a wrapped line inside its own indentation', () => {
    const store = new PuzzleStore(greet)
    const { container } = render(<PuzzleCode spec={greet} store={store} onEnter={() => {}} />)
    const [def, body] = container.querySelectorAll<HTMLElement>('.cm-line')
    expect([def.style.paddingLeft, def.style.textIndent]).toEqual(['2ch', '-2ch'])
    expect([body.style.paddingLeft, body.style.textIndent]).toEqual(['6ch', '-6ch'])
  })

  it('keeps the current language when a new template or store rebuilds the editor', () => {
    const noop = () => {}
    const page = (over: Partial<PuzzleSpec>, store: PuzzleStore) => (
      <PuzzleCode spec={{ ...greet, ...over }} store={store} onEnter={noop} />
    )
    const store = new PuzzleStore(greet)
    const { container, rerender } = render(page({}, store))
    const shown = () =>
      EditorView.findFromDOM(container.querySelector<HTMLElement>('.cm-editor')!)?.state.facet(language)?.name
    expect(shown()).toBe('python')
    rerender(page({ language: 'css' }, store))
    expect(shown()).toBe('css')
    rerender(page({ language: 'css' }, new PuzzleStore(greet)))
    expect(shown()).toBe('css')
    rerender(page({ language: 'css', template: 'a { color: {{BLANK_1}} }' }, store))
    expect(shown()).toBe('css')
    // Both at once.
    rerender(page({ language: 'java', template: 'int x = {{BLANK_1}};' }, store))
    expect(shown()).toBe('java')
  })

  it('colours the code by what is in the gaps, and follows a change of language', () => {
    const quote = { ...greet, template: 'x = "a{{BLANK_1}} + y' }
    const store = new PuzzleStore(quote)
    const page = (language: PuzzleSpec['language']) => (
      <PuzzleCode spec={{ ...quote, language }} store={store} onEnter={() => {}} />
    )
    const { container, rerender } = render(page('python'))
    const colourOf = (text: string): string => {
      const at = [...container.querySelectorAll('.cm-line span')].find((e) => e.textContent === text)!
      // jsdom does not work out a var(), so the rule itself is read.
      const rules = [...container.querySelector<HTMLStyleElement>('.pz-code style')!.sheet!.cssRules] as CSSStyleRule[]
      return rules.find((r) => at.matches(r.selectorText))?.style.color ?? ''
    }
    expect(colourOf('y')).toBe('var(--t-syntax-string)')
    fireEvent.input(container.querySelector('.pz-field')!, { target: { value: '"' } })
    expect(colourOf('y')).toBe('var(--t-code-plain)')
    expect(colourOf('a')).toBe('var(--t-syntax-string)')
    act(() => store.reset())
    expect(colourOf('y')).toBe('var(--t-syntax-string)')
    rerender(page('html'))
    expect(colourOf('a')).not.toBe('var(--t-syntax-string)')
  })

  it('counts tabs to the next stop when it measures indentation', () => {
    expect(leadingColumns('\tx', 4)).toBe(4)
    expect(leadingColumns('  \tx', 4)).toBe(4)
    expect(leadingColumns('x', 4)).toBe(0)
    expect(leadingColumns('', 4)).toBe(0)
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

  it('marks the gap a hint points at until the next edit', () => {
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

  it('calls onEnter once for a held Enter, and keeps every repeat from the browser', () => {
    const store = new PuzzleStore(greet)
    let entered = 0
    render(<PuzzleCode spec={greet} store={store} isDark={false} onEnter={() => entered++} />)
    const field = screen.getByRole('textbox', { name: 'Blank 1 of 1' })
    const enter = (repeat: boolean) => fireEvent.keyDown(field, { key: 'Enter', repeat })
    expect(enter(false)).toBe(false)
    expect(enter(true)).toBe(false)
    expect(enter(true)).toBe(false)
    expect(entered).toBe(1)
    enter(false)
    expect(entered).toBe(2)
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

const twoLines = spec(
  fromTapBuildBlock({
    template: 'x = {{SLOT_1}}\ny = {{SLOT_2}}',
    solutions: { '1': ['a'], '2': ['b'] },
    distractors: ['c'],
  }),
)

const loopSpec = spec(
  fromTapBuildBlock({
    template: 'for {{SLOT_1}}:\n    print(i)',
    solutions: { '1': ['i', ' in ', 'range(3)'] },
  }),
)

function tokenId(s: PuzzleSpec, text: string): number {
  return s.tokens.find((t) => t.text === text)!.id
}

function check(s: PuzzleSpec, store: PuzzleStore): void {
  act(() => store.setMarks(grade(s, store)))
}

describe('PuzzleCode wrong lines and chips', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('wrong lines are marked', () => {
    const store = new PuzzleStore(twoLines)
    const { container } = render(<PuzzleCode spec={twoLines} store={store} isDark={false} onEnter={() => {}} />)
    act(() => {
      store.place(tokenId(twoLines, 'a'))
      store.place(tokenId(twoLines, 'c'))
    })
    const slot2 = container.querySelector('[data-blank="SLOT_2"]')!
    check(twoLines, store)
    const wrong = container.querySelectorAll('.cm-line.pz-line-wrong')
    expect(wrong.length).toBe(1)
    expect(wrong[0].contains(slot2)).toBe(true)
    // The slot widget is the same element: marking lines does not rebuild widgets.
    expect(container.querySelector('[data-blank="SLOT_2"]')).toBe(slot2)
    const gutter = container.querySelectorAll('.cm-gutterElement.pz-gutter-wrong')
    expect(gutter.length).toBe(1)
    expect(gutter[0].textContent).toBe('2')
  })

  it('a typed field sits in a wrapper that keeps its element and focus across store updates', () => {
    const store = new PuzzleStore(greet)
    render(<PuzzleCode spec={greet} store={store} isDark={false} onEnter={() => {}} />)
    const field = screen.getByRole('textbox', { name: 'Blank 1 of 1' }) as HTMLInputElement
    const wrap = field.parentElement as HTMLElement
    expect(wrap.classList.contains('pz-field-wrap')).toBe(true)
    field.focus()
    fireEvent.input(field, { target: { value: 'na' } })
    act(() => store.setText('BLANK_1', 'nam'))
    expect(screen.getByRole('textbox', { name: 'Blank 1 of 1' })).toBe(field)
    expect(field.parentElement).toBe(wrap)
    expect(field.value).toBe('nam')
    expect(document.activeElement).toBe(field)
  })

  it('a click on the field wrapper (its touch hit area) focuses the field', () => {
    const store = new PuzzleStore(greet)
    render(<PuzzleCode spec={greet} store={store} isDark={false} onEnter={() => {}} />)
    const field = screen.getByRole('textbox', { name: 'Blank 1 of 1' }) as HTMLInputElement
    const wrap = field.parentElement as HTMLElement
    expect(wrap.classList.contains('pz-field-wrap')).toBe(true)
    expect(document.activeElement).not.toBe(field)
    fireEvent.click(wrap)
    expect(document.activeElement).toBe(field)
  })

  it('clearing a wrong line keeps the typed field and its focus', () => {
    const store = new PuzzleStore(greet)
    const { container } = render(<PuzzleCode spec={greet} store={store} isDark={false} onEnter={() => {}} />)
    const field = screen.getByRole('textbox', { name: 'Blank 1 of 1' }) as HTMLInputElement
    fireEvent.input(field, { target: { value: 'nam' } })
    check(greet, store)
    expect(container.querySelectorAll('.cm-line.pz-line-wrong').length).toBe(1)
    field.focus()
    fireEvent.input(field, { target: { value: 'name' } })
    expect(container.querySelectorAll('.cm-line.pz-line-wrong').length).toBe(0)
    expect(screen.getByRole('textbox', { name: 'Blank 1 of 1' })).toBe(field)
    expect(document.activeElement).toBe(field)
  })

  it('correct chip shows a check mark', () => {
    const store = new PuzzleStore(twoLines)
    render(<PuzzleCode spec={twoLines} store={store} isDark={false} onEnter={() => {}} />)
    act(() => {
      store.place(tokenId(twoLines, 'a'))
      store.place(tokenId(twoLines, 'b'))
    })
    expect(screen.getByRole('button', { name: 'Remove a' }).querySelector('.pz-rmm')).toBeTruthy()
    check(twoLines, store)
    const chip = screen.getByRole('button', { name: 'Remove a' })
    expect(chip.querySelector('.pz-okm')).toBeTruthy()
    expect(chip.querySelector('.pz-rmm')).toBeNull()
    expect(chip.querySelector('.pz-okm')!.getAttribute('aria-hidden')).toBe('true')
  })

  it('touch tap arms then removes', () => {
    vi.stubGlobal('matchMedia', (query: string) => ({
      matches: query === '(pointer: coarse)',
      media: query,
      addEventListener: () => {},
      removeEventListener: () => {},
    }))
    const store = new PuzzleStore(loopSpec)
    render(<PuzzleCode spec={loopSpec} store={store} isDark={false} onEnter={() => {}} />)
    act(() => {
      store.place(tokenId(loopSpec, 'i'))
    })
    fireEvent.click(screen.getByRole('button', { name: 'Remove i' }))
    const armed = screen.getByRole('button', { name: 'Line 1 gap: i. Tap again to take it out' })
    expect(armed.getAttribute('aria-pressed')).toBe('true')
    expect(armed.classList.contains('pz-armed')).toBe(true)
    expect(store.getSnapshot().slots.SLOT_1).toEqual([tokenId(loopSpec, 'i')])
    fireEvent.click(armed)
    expect(store.getSnapshot().slots.SLOT_1).toEqual([])
  })

  it('mouse click removes at once', () => {
    vi.stubGlobal('matchMedia', (query: string) => ({
      matches: false,
      media: query,
      addEventListener: () => {},
      removeEventListener: () => {},
    }))
    const store = new PuzzleStore(loopSpec)
    render(<PuzzleCode spec={loopSpec} store={store} isDark={false} onEnter={() => {}} />)
    act(() => {
      store.place(tokenId(loopSpec, 'i'))
    })
    fireEvent.click(screen.getByRole('button', { name: 'Remove i' }))
    expect(store.getSnapshot().slots.SLOT_1).toEqual([])
    expect(store.getSnapshot().armed).toBeNull()
  })
})

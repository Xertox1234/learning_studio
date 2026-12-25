import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, fireEvent, render, screen } from '@testing-library/react'
import PuzzleStep, { CHECK_DELAY_MS, UNDO_MS } from './PuzzleStep'
import { fromFillBlankBlock, fromTapBuildBlock } from '../puzzle/parse'
import type { ParseResult, PuzzleSpec } from '../puzzle/types'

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

// Three slots; `count` is the distractor, so nums, count, x leaves slot 2 wrong.
const slots = spec(
  fromTapBuildBlock({
    template: 'n = {{SLOT_1}}.{{SLOT_2}}({{SLOT_3}})',
    solutions: { '1': ['nums'], '2': ['len'], '3': ['x'] },
    distractors: ['count'],
  }),
)

const typed = spec(fromFillBlankBlock({ template: 'x = {{BLANK_1}}', solutions: { '1': '1' } }))

// One typed blank and one slot, built by hand: no block type mixes them.
const mixed: PuzzleSpec = {
  language: 'python',
  template: 'x = {{BLANK_1}} + {{SLOT_2}}',
  blanks: [
    { id: 'BLANK_1', kind: 'text', size: 4, position: 1 },
    { id: 'SLOT_2', kind: 'slot', size: 1, position: 2 },
  ],
  tokens: [
    { id: 0, text: 'a' },
    { id: 1, text: 'b' },
  ],
  expected: { BLANK_1: { kind: 'text', accepted: ['1'] }, SLOT_2: { kind: 'slot', tokens: ['a'] } },
  explanation: '',
}

const button = (name: string | RegExp) => screen.getByRole('button', { name })
const verdict = () => document.querySelector('.sp-verdict') as HTMLElement
const head = () => verdict().querySelector('.sp-vhead')?.textContent
const place = (text: string) => fireEvent.click(button(`Place ${text}`))
const check = () => fireEvent.click(button(/^Check/))

function renderStep(s: PuzzleSpec) {
  return render(<PuzzleStep spec={s} title="Count" isDark={false} onNext={() => {}} />)
}

function reducedMotion(on: boolean) {
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches: on && query === '(prefers-reduced-motion: reduce)',
    media: query,
    addEventListener: () => {},
    removeEventListener: () => {},
  }))
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] })
})

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

describe('PuzzleStep check flow', () => {
  it('Check shows Checking then the verdict', () => {
    renderStep(slots)
    place('nums')
    place('count')
    place('x')
    check()
    expect(button(/^Checking…/)).toBeTruthy()
    expect(document.querySelector('.sp-primary.is-running')).toBeTruthy()
    expect(verdict().textContent).not.toContain('Not quite')
    act(() => {
      vi.advanceTimersByTime(CHECK_DELAY_MS)
    })
    expect(head()).toBe('Not quite · 2 of 3 right')
    expect(document.querySelector('.sp-primary.is-running')).toBeNull()
  })

  it('reduced motion checks at once', () => {
    reducedMotion(true)
    renderStep(slots)
    place('nums')
    place('count')
    place('x')
    check()
    expect(head()).toBe('Not quite · 2 of 3 right')
  })

  it('wrong pieces go back and are named', () => {
    reducedMotion(true)
    renderStep(slots)
    place('nums')
    place('count')
    place('x')
    check()
    const back = button('Place count (already tried)')
    expect(back.getAttribute('aria-disabled')).toBe('false')
    expect(back.textContent).toContain('tried')
    const line = verdict().querySelector('.sp-next') as HTMLElement
    expect(line.textContent).toBe('count is back in your pieces.')
    expect(line.querySelector('code')?.textContent).toBe('count')
    const icon = verdict().querySelector('svg.sp-vicon-wavy')
    expect(icon?.getAttribute('aria-hidden')).toBe('true')
    expect(icon?.nextElementSibling?.classList.contains('sp-vbody')).toBe(true)
  })

  it('names two returned pieces', () => {
    reducedMotion(true)
    renderStep(slots)
    place('nums')
    place('x')
    place('count')
    check()
    expect(head()).toBe('Not quite · 1 of 3 right')
    expect(verdict().querySelector('.sp-next')?.textContent).toBe('x and count are back in your pieces.')
  })

  it('names three returned pieces', () => {
    reducedMotion(true)
    renderStep(slots)
    place('len')
    place('count')
    place('nums')
    check()
    expect(verdict().querySelector('.sp-next')?.textContent).toBe(
      'len, count and nums are back in your pieces.',
    )
  })

  it('typed-only wrong check keeps text', () => {
    reducedMotion(true)
    renderStep(typed)
    const box = screen.getByRole('textbox', { name: 'Blank 1 of 1' }) as HTMLInputElement
    fireEvent.input(box, { target: { value: '2' } })
    check()
    expect(box.value).toBe('2')
    expect(head()).toBe('Not quite · 0 of 1 right')
    expect(verdict().querySelector('.sp-next')?.textContent).toBe(
      'Change the marked parts and check again.',
    )
  })

  it('ignores a second Check while checking', () => {
    renderStep(slots)
    place('nums')
    place('count')
    place('x')
    check()
    check()
    act(() => {
      vi.advanceTimersByTime(CHECK_DELAY_MS)
    })
    expect(head()).toBe('Not quite · 2 of 3 right')
    expect(verdict().querySelector('.sp-next')?.textContent).toBe('count is back in your pieces.')
  })

  it('Start over then Undo restores', () => {
    renderStep(slots)
    place('nums')
    place('count')
    fireEvent.click(button(/Start over/))
    const v = verdict()
    expect(v.querySelector('.sp-vhead')?.textContent).toBe('Started over')
    expect(v.querySelector('.sp-explain')?.textContent).toBe(
      'Every gap is empty and all pieces are back. Your hints stay used.',
    )
    expect(v.querySelector('.sp-next')?.textContent).toBe('Changed your mind? Undo puts your 2 pieces back.')
    expect(button('Undo').querySelector('.pz-undo-timer')).toBeTruthy()
    expect(v.querySelector('svg.sp-vicon-restart')?.getAttribute('aria-hidden')).toBe('true')
    fireEvent.click(button('Undo'))
    expect(button('Remove nums')).toBeTruthy()
    expect(button('Remove count')).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Undo' })).toBeNull()
    // Focus leaves the vanished Undo for the first piece still in the bank.
    const active = document.activeElement as HTMLElement
    expect(active.classList.contains('pz-token')).toBe(true)
    expect(active.getAttribute('aria-disabled')).toBe('false')
    expect(verdict().querySelector('.sp-vhead')?.textContent).toBe('Your answer is back.')
    place('x')
    expect(verdict().textContent).not.toContain('Your answer is back.')
  })

  it('says 1 piece in the Undo line', () => {
    const mixed = spec(
      fromTapBuildBlock({
        template: 'n = {{SLOT_1}}',
        solutions: { '1': ['nums'] },
        distractors: ['count'],
      }),
    )
    renderStep(mixed)
    place('nums')
    fireEvent.click(button(/Start over/))
    expect(verdict().querySelector('.sp-next')?.textContent).toBe(
      'Changed your mind? Undo puts your 1 piece back.',
    )
  })

  it('says typing in the Undo line for a typed puzzle', () => {
    renderStep(typed)
    fireEvent.input(screen.getByRole('textbox', { name: 'Blank 1 of 1' }), { target: { value: '2' } })
    fireEvent.click(button(/Start over/))
    expect(verdict().querySelector('.sp-next')?.textContent).toBe(
      'Changed your mind? Undo puts your typing back.',
    )
    fireEvent.click(button('Undo'))
    expect((screen.getByRole('textbox', { name: 'Blank 1 of 1' }) as HTMLInputElement).value).toBe('2')
  })

  it('says pieces and typing in the Undo line', () => {
    renderStep(mixed)
    fireEvent.input(screen.getByRole('textbox', { name: 'Blank 1 of 2' }), { target: { value: '2' } })
    place('b')
    fireEvent.click(button(/Start over/))
    expect(verdict().querySelector('.sp-next')?.textContent).toBe(
      'Changed your mind? Undo puts your 1 piece and your typing back.',
    )
  })

  it('returned pieces win over a wrong typed blank', () => {
    reducedMotion(true)
    renderStep(mixed)
    const box = screen.getByRole('textbox', { name: 'Blank 1 of 2' }) as HTMLInputElement
    fireEvent.input(box, { target: { value: '2' } })
    place('b')
    check()
    expect(head()).toBe('Not quite · 0 of 2 right')
    expect(verdict().querySelector('.sp-next')?.textContent).toBe('b is back in your pieces.')
    expect(box.value).toBe('2')
  })

  it('Undo disappears after 6 seconds', () => {
    renderStep(slots)
    place('nums')
    fireEvent.click(button(/Start over/))
    // Only the focus placed there after Start over: the clock still runs.
    expect(document.activeElement).toBe(button('Undo'))
    act(() => {
      vi.advanceTimersByTime(UNDO_MS - 1)
    })
    expect(button('Undo')).toBeTruthy()
    act(() => {
      vi.advanceTimersByTime(1)
    })
    expect(screen.queryByRole('button', { name: 'Undo' })).toBeNull()
    expect((document.activeElement as HTMLElement).classList.contains('pz-token')).toBe(true)
    expect(verdict().querySelector('.sp-vhead')?.textContent).toBe('Started over')
    expect(verdict().querySelector('.sp-next')).toBeNull()
  })

  it('focus is on Undo after Start over', () => {
    renderStep(slots)
    place('nums')
    fireEvent.click(button(/Start over/))
    expect(document.activeElement).toBe(button('Undo'))
    // The focus we placed doesn't pause the clock.
    expect(button('Undo').classList.contains('is-paused')).toBe(false)
  })

  it('focus moves from Start over to Undo, unpaused', () => {
    renderStep(slots)
    place('nums')
    const startOver = button(/Start over/)
    startOver.focus()
    fireEvent.click(startOver)
    expect(document.activeElement).toBe(button('Undo'))
    expect(button('Undo').classList.contains('is-paused')).toBe(false)
  })

  it('the Undo window waits after the learner re-focuses Undo, then runs out the rest', () => {
    renderStep(slots)
    place('nums')
    fireEvent.click(button(/Start over/))
    act(() => button('Undo').blur())
    act(() => {
      vi.advanceTimersByTime(2000)
    })
    act(() => button('Undo').focus())
    act(() => {
      vi.advanceTimersByTime(UNDO_MS * 3)
    })
    expect(button('Undo')).toBeTruthy()
    act(() => button('Undo').blur())
    expect(button('Undo').classList.contains('is-paused')).toBe(false)
    act(() => {
      vi.advanceTimersByTime(UNDO_MS - 2000 - 1)
    })
    expect(button('Undo')).toBeTruthy()
    act(() => {
      vi.advanceTimersByTime(1)
    })
    expect(screen.queryByRole('button', { name: 'Undo' })).toBeNull()
  })

  it('the Undo window waits while the pointer is on Undo', () => {
    renderStep(slots)
    place('nums')
    fireEvent.click(button(/Start over/))
    fireEvent.mouseEnter(button('Undo'))
    expect(button('Undo').classList.contains('is-paused')).toBe(true)
    act(() => {
      vi.advanceTimersByTime(UNDO_MS * 2)
    })
    expect(button('Undo')).toBeTruthy()
    fireEvent.mouseLeave(button('Undo'))
    act(() => {
      vi.advanceTimersByTime(UNDO_MS)
    })
    expect(screen.queryByRole('button', { name: 'Undo' })).toBeNull()
  })

  it('focus moves to a piece when an edit closes Undo while it has focus', () => {
    renderStep(slots)
    place('nums')
    fireEvent.click(button(/Start over/))
    expect(document.activeElement).toBe(button('Undo'))
    fireEvent.keyDown(button('Undo'), { key: '1' })
    expect(screen.queryByRole('button', { name: 'Undo' })).toBeNull()
    const active = document.activeElement as HTMLElement
    expect(active.classList.contains('pz-token')).toBe(true)
    expect(active.getAttribute('aria-disabled')).toBe('false')
  })

  it('undo window closes on edit', () => {
    renderStep(slots)
    place('nums')
    fireEvent.click(button(/Start over/))
    expect(button('Undo')).toBeTruthy()
    place('len')
    expect(screen.queryByRole('button', { name: 'Undo' })).toBeNull()
    expect(verdict().textContent).not.toContain('Started over')
  })

  it('undo window closes on hint', () => {
    renderStep(slots)
    place('nums')
    fireEvent.click(button(/Start over/))
    expect(button('Undo')).toBeTruthy()
    fireEvent.click(button(/^Hint/))
    expect(screen.queryByRole('button', { name: 'Undo' })).toBeNull()
    expect(verdict().textContent).not.toContain('Started over')
  })

  it('fresh outline after Start over', () => {
    const { container } = renderStep(slots)
    const root = container.querySelector('.pz-puzzle') as HTMLElement
    place('nums')
    expect(root.classList.contains('pz-fresh')).toBe(false)
    fireEvent.click(button(/Start over/))
    expect(root.classList.contains('pz-fresh')).toBe(true)
    act(() => {
      vi.advanceTimersByTime(UNDO_MS)
    })
    expect(root.classList.contains('pz-fresh')).toBe(true)
    place('nums')
    expect(root.classList.contains('pz-fresh')).toBe(false)
  })

  it('hint message still replaces the verdict', () => {
    reducedMotion(true)
    renderStep(slots)
    place('nums')
    place('count')
    place('x')
    check()
    expect(verdict().textContent).toContain('Not quite')
    fireEvent.click(button(/^Hint/))
    expect(verdict().textContent).not.toContain('Not quite')
    expect(verdict().textContent).not.toBe('')
  })

  it('turns on the number keys for the lesson card', () => {
    renderStep(slots)
    fireEvent.keyDown(window, { key: '1' })
    expect(document.querySelectorAll('.pz-token-used').length).toBe(1)
  })

  it('leaves the page-wide keys alone when shortcuts are off', () => {
    render(<PuzzleStep spec={slots} title="Count" isDark={false} onNext={() => {}} shortcuts={false} />)
    fireEvent.keyDown(window, { key: '1' })
    fireEvent.keyDown(document.body, { key: 'h' })
    expect(document.querySelectorAll('.pz-token-used').length).toBe(0)
    expect(button(/^Hint/).textContent).toBe('Hint · 3 left')
  })

  it('clears its timers on unmount', () => {
    const { unmount } = renderStep(slots)
    place('nums')
    place('count')
    place('x')
    check()
    unmount()
    expect(vi.getTimerCount()).toBe(0)
  })
})

describe('PuzzleStep Check before the answer is complete', () => {
  const REASON = 'Fill every gap first.'
  const primary = () => document.querySelector('.sp-primary') as HTMLButtonElement

  it('is aria-disabled, not disabled, and stays focusable', () => {
    renderStep(slots)
    const c = primary()
    expect(c.getAttribute('aria-disabled')).toBe('true')
    expect(c.disabled).toBe(false)
    c.focus()
    expect(document.activeElement).toBe(c)
  })

  it('pressing it does not check and shows the reason', () => {
    renderStep(slots)
    place('nums')
    check()
    expect(primary().textContent).not.toContain('Checking')
    act(() => {
      vi.advanceTimersByTime(CHECK_DELAY_MS * 2)
    })
    expect(primary().textContent).not.toContain('Checking')
    expect(verdict().textContent).toContain(REASON)
    expect(verdict().textContent).not.toContain('Not quite')
    expect(document.querySelectorAll('.pz-correct, .pz-incorrect').length).toBe(0)
  })

  it('Mod+Enter on an incomplete answer shows the reason', () => {
    renderStep(slots)
    fireEvent.keyDown(window, { key: 'Enter', ctrlKey: true })
    act(() => {
      vi.advanceTimersByTime(CHECK_DELAY_MS * 2)
    })
    expect(verdict().textContent).toContain(REASON)
    expect(verdict().textContent).not.toContain('Not quite')
  })

  it('Enter in an empty typed blank shows the reason', () => {
    renderStep(typed)
    fireEvent.keyDown(screen.getByRole('textbox', { name: 'Blank 1 of 1' }), { key: 'Enter' })
    act(() => {
      vi.advanceTimersByTime(CHECK_DELAY_MS * 2)
    })
    expect(verdict().textContent).toContain(REASON)
    expect(verdict().textContent).not.toContain('Correct')
  })

  it('the reason goes at the next change, and Check works once complete', () => {
    reducedMotion(true)
    renderStep(slots)
    check()
    expect(verdict().textContent).toContain(REASON)
    place('nums')
    expect(verdict().textContent).not.toContain(REASON)
    place('len')
    place('x')
    expect(primary().getAttribute('aria-disabled')).toBeNull()
    check()
    expect(head()).toBe('Correct')
  })

  it('the reason shows over the Started over notice', () => {
    renderStep(slots)
    place('nums')
    fireEvent.click(button(/Start over/))
    expect(head()).toBe('Started over')
    check()
    expect(verdict().textContent).toContain(REASON)
  })

  it('the reason does not come back after Start over and Undo', () => {
    renderStep(slots)
    place('nums')
    check()
    expect(verdict().textContent).toContain(REASON)
    fireEvent.click(button(/Start over/))
    fireEvent.click(button('Undo'))
    expect(head()).toBe('Your answer is back.')
    expect(verdict().textContent).not.toContain(REASON)
  })

  it('after a wrong check it points at the line under Not quite and does nothing', () => {
    reducedMotion(true)
    renderStep(typed)
    const field = screen.getByRole('textbox', { name: 'Blank 1 of 1' }) as HTMLInputElement
    field.value = '2'
    fireEvent.input(field)
    check()
    expect(head()).toBe('Not quite · 0 of 1 right')
    const c = primary()
    expect(c.getAttribute('aria-disabled')).toBe('true')
    const why = document.getElementById(c.getAttribute('aria-describedby') ?? '')
    expect(why?.textContent).toBe('Change the marked parts and check again.')
    check()
    expect(head()).toBe('Not quite · 0 of 1 right')
    expect(verdict().textContent).not.toContain(REASON)
  })
})

describe('PuzzleStep with Enter held down', () => {
  const field = () => screen.getByRole('textbox', { name: 'Blank 1 of 1' }) as HTMLInputElement
  /** False when the page stopped the browser's own action. */
  const enter = (repeat = false) => fireEvent.keyDown(field(), { key: 'Enter', repeat })
  const finishCheck = () =>
    act(() => {
      vi.advanceTimersByTime(CHECK_DELAY_MS)
    })

  function renderAnswered(answer: string) {
    const onNext = vi.fn()
    render(<PuzzleStep spec={typed} title="Count" isDark={false} onNext={onNext} />)
    fireEvent.input(field(), { target: { value: answer } })
    return onNext
  }

  it('in a gap, shows Correct and stays on the card', () => {
    const onNext = renderAnswered('1')
    enter()
    enter(true)
    finishCheck()
    expect(head()).toBe('Correct')
    enter(true)
    enter(true)
    expect(onNext).not.toHaveBeenCalled()
    expect(head()).toBe('Correct')
  })

  it('in a gap, a second separate press continues', () => {
    const onNext = renderAnswered('1')
    enter()
    finishCheck()
    enter(true)
    enter()
    expect(onNext).toHaveBeenCalledTimes(1)
  })

  it('in a gap, every repeat is still kept from the browser', () => {
    renderAnswered('1')
    expect(enter()).toBe(false)
    expect(enter(true)).toBe(false)
  })

  it('on the Check button, only the first press reaches the button', () => {
    renderAnswered('1')
    const primary = button(/^Check/)
    // The browser presses a focused button on each Enter it is not told to leave alone.
    expect(fireEvent.keyDown(primary, { key: 'Enter' })).toBe(true)
    expect(fireEvent.keyDown(primary, { key: 'Enter', repeat: true })).toBe(false)
    expect(fireEvent.keyDown(primary, { key: 'Tab', repeat: true })).toBe(true)
  })
})

describe('PuzzleStep with HTML', () => {
  const html = spec(
    fromTapBuildBlock({
      language: 'html',
      template: '<h1>Shop{{SLOT_1}}\n<p>Open today.</p>',
      solutions: { '1': ['</h1>'] },
      distractors: ['</p>'],
    }),
  )
  const sentence = () => document.querySelector('.pz-say p')?.textContent

  it('links the code to the page, before and after the check', () => {
    renderStep(html)
    expect(document.querySelector('.pz-linked')).toBeTruthy()
    expect(sentence()).toContain('nothing ends it')
    place('</h1>')
    check()
    act(() => vi.advanceTimersByTime(CHECK_DELAY_MS))
    expect(head()).toContain('Correct')
    expect(sentence()).toBe('The heading ends at </h1>. The line below is an ordinary paragraph.')
    // Still there to look at once it is solved.
    fireEvent.click(button('Show the next part'))
    expect(sentence()).toContain('paragraph of its own')
  })

  it('leaves Python cards as they were', () => {
    renderStep(slots)
    expect(document.querySelector('.pz-linked, .pz-say, iframe')).toBeNull()
  })
})

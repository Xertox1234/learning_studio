import { StrictMode, useState, type ComponentProps } from 'react'
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import StepPlayer from '../step-player/StepPlayer'
import { lessonCards, type LessonBlock } from '../step-player/lessonCards'
import { STOP_DELAY_MS } from './LessonTour'
import { tourCopy as copy } from './tourCopy'
import { TOUR_PARTS, type TourPart } from './useLessonTour'

vi.mock('../../utils/api', () => ({ api: { post: vi.fn(() => Promise.resolve()) }, apiRequest: vi.fn() }))

beforeAll(() => {
  const emptyList = (): DOMRectList => Object.assign([], { item: () => null }) as unknown as DOMRectList
  Range.prototype.getClientRects ??= emptyList
  Range.prototype.getBoundingClientRect ??= () => new DOMRect(0, 0, 0, 0)
})

let reducedMotion = true
beforeEach(() => {
  reducedMotion = true
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches: reducedMotion && query === '(prefers-reduced-motion: reduce)',
    media: query,
    addEventListener: () => {},
    removeEventListener: () => {},
  }))
  // Only the tour's clock: the timers testing-library waits with stay real.
  vi.useFakeTimers({ toFake: ['performance'] })
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

const text: LessonBlock = { type: 'text', id: 't', value: 'Read this.' }
const quiz: LessonBlock = {
  type: 'quiz',
  id: 'q',
  value: { question: 'Which one?', options: ['first', 'second'], correct_answer: 1 },
}
const typed: LessonBlock = {
  type: 'fill_blank_code',
  id: 'f',
  value: { title: 'Typed', template: 'return {{BLANK_1}}', solutions: { '1': 'name' } },
}
const choices: LessonBlock = {
  type: 'multiple_choice_code',
  id: 'm',
  value: {
    title: 'Choices',
    template: 'return {{CHOICE_1}}',
    choices: { '1': ['a', 'b'] },
    solutions: { '1': 'a' },
  },
}
const pieces: LessonBlock = {
  type: 'tap_build_code',
  id: 'p',
  value: { title: 'Pieces', template: 'print{{SLOT_1}}', solutions: { '1': ['(', 'x', ')'] } },
}

type Extra = Partial<ComponentProps<typeof StepPlayer>>

/** The player on a page that remembers what was seen, as the lesson page does. */
function Page({ blocks, seen, onSeen, extra }: { blocks: LessonBlock[]; seen: TourPart[]; onSeen: (p: TourPart[]) => void; extra: Extra }) {
  const [now, setNow] = useState(seen)
  return (
    <StepPlayer
      cards={lessonCards(blocks)}
      renderReading={(bs) => <p>{bs.map((b) => String(b.value)).join(' ')}</p>}
      onExit={() => {}}
      pageId={7}
      tour={{
        seen: now,
        onSeen: (parts) => {
          onSeen(parts)
          setNow((had) => [...had, ...parts])
        },
      }}
      {...extra}
    />
  )
}

function open(blocks: LessonBlock[], seen: TourPart[] = [], extra: Extra = {}) {
  const onSeen = vi.fn()
  render(<Page blocks={blocks} seen={seen} onSeen={onSeen} extra={extra} />)
  return onSeen
}

const opening = <p>About this lesson</p>
const popup = () => screen.getByRole('dialog')
const noPopup = () => expect(screen.queryByRole('dialog')).toBeNull()
const named = (title: string) => screen.getByRole('dialog', { name: title })
const inPopup = (name: string) => within(popup()).getByRole('button', { name })
const press = (name: string) => {
  act(() => void vi.advanceTimersByTime(STOP_DELAY_MS))
  fireEvent.click(inPopup(name))
}
const button = (name: string | RegExp) => screen.getByRole('button', { name })
const stage = () => screen.getByRole('group', { name: 'Lesson card' })
const focused = () => document.activeElement as HTMLElement
const focusIsInside = () => expect(popup().contains(document.activeElement)).toBe(true)

describe('the opening part', () => {
  it('explains the dots, the tutor and the close button, then reports the part', () => {
    const onSeen = open([text], [], { opening })
    expect(named(copy.dots.title).textContent).toContain(copy.count(1, 3))
    press(copy.next)
    expect(named(copy.tutorAi.title).textContent).toContain(copy.count(2, 3))
    focusIsInside()
    press(copy.next)
    expect(named(copy.leave.title).textContent).toContain(copy.count(3, 3))
    expect(onSeen).not.toHaveBeenCalled()
    press(copy.done)
    noPopup()
    expect(onSeen).toHaveBeenCalledExactlyOnceWith(['opening'])
  })

  it('says what this learner’s tutor does', () => {
    open([text], [], { opening, tutorMode: 'scripted' })
    press(copy.next)
    expect(named(copy.tutorHints.title).textContent).toContain(copy.tutorHints.body)
  })

  it('waits for the lesson’s own opening card', () => {
    const onSeen = open([text], [], { chapterIntro: <p>About this chapter</p>, opening })
    noPopup()
    fireEvent.click(button(/^Continue/))
    expect(named(copy.dots.title)).toBeTruthy()
    focusIsInside()
    fireEvent.keyDown(focused(), { key: 'Escape' })
    noPopup()
    expect(onSeen).toHaveBeenCalledExactlyOnceWith(['opening'])
    expect(document.activeElement).toBe(stage())
  })

  it('leaves out a stop whose control is not there, and counts the rest', () => {
    // Without a page id nobody can press the tutor.
    open([text], [], { opening, pageId: undefined })
    expect(named(copy.dots.title).textContent).toContain(copy.count(1, 2))
    press(copy.next)
    expect(named(copy.leave.title).textContent).toContain(copy.count(2, 2))
  })

  it('shows nothing on a reading card', () => {
    open([text])
    noPopup()
  })

  it.each([
    ['the opening card', { opening }],
    ['the chapter card and the opening card', { chapterIntro: <p>About this chapter</p>, opening }],
  ])('comes on the card a lesson resumed past %s opens at', (_, leading) => {
    const onSeen = open([quiz, text], [], { ...leading, initialIndex: 1 })
    expect(screen.getByText('Read this.')).toBeTruthy()
    expect(named(copy.dots.title).textContent).toContain(copy.count(1, 3))
    focusIsInside()
    press(copy.next)
    press(copy.next)
    press(copy.done)
    noPopup()
    expect(onSeen).toHaveBeenCalledExactlyOnceWith(['opening'])
    expect(document.activeElement).toBe(stage())
  })

  it.each([
    ['quiz', quiz, copy.question.title, 'question'],
    ['puzzle', typed, copy.puzzle.title, 'puzzle'],
  ] as const)('comes before the %s’s own part in a lesson resumed there', (_, block, title, part) => {
    const onSeen = open([text, block], [], { opening, initialIndex: 1 })
    expect(named(copy.dots.title)).toBeTruthy()
    fireEvent.keyDown(focused(), { key: 'Escape' })
    expect(named(title)).toBeTruthy()
    focusIsInside()
    // The same Escape, still held.
    fireEvent.keyDown(focused(), { key: 'Escape', repeat: true })
    expect(named(title)).toBeTruthy()
    press(copy.done)
    noPopup()
    expect(onSeen.mock.calls).toEqual([[['opening']], [[part]]])
    expect(document.activeElement).toBe(stage())
  })

  it('skipped in a resumed lesson, ends the card’s own part too', () => {
    const onSeen = open([text, quiz], [], { opening, initialIndex: 1 })
    press(copy.skip)
    noPopup()
    expect(onSeen).toHaveBeenCalledExactlyOnceWith([...TOUR_PARTS])
  })
})

describe('what a screen reader is told', () => {
  /** The words the pop-up is described by, in order. */
  const description = () =>
    (popup().getAttribute('aria-describedby') ?? '')
      .split(' ')
      .map((id) => document.getElementById(id)?.textContent)
      .join(' ')

  it.each([
    ['ai', copy.tutorAi],
    ['scripted', copy.tutorHints],
  ] as const)('names each opening stop’s control by its own name, and counts the stops: %s', (tutorMode, tutor) => {
    open([text], [], { opening, tutorMode })
    const controls = () => [
      screen.getByRole('progressbar'),
      document.querySelector('[data-tour="tutor"] button') as HTMLElement,
      document.querySelector('[data-tour="leave"]') as HTMLElement,
    ]
    for (const [at, words] of [copy.dots, tutor, copy.leave].entries()) {
      const control = controls()[at]
      const name = control.getAttribute('aria-label') ?? control.textContent ?? ''
      expect(name).not.toBe('')
      expect(words.control).toContain(name)
      expect(description()).toContain(words.body)
      expect(description()).toContain(words.control)
      expect(description()).toContain(copy.count(at + 1, 3))
      expect(within(popup()).getByText(words.control).className).toBe('sr-only')
      if (at < 2) press(copy.next)
    }
  })
})

describe('skipping', () => {
  it('ends the whole tour', () => {
    const onSeen = open([text], [], { opening })
    press(copy.skip)
    noPopup()
    expect(onSeen).toHaveBeenCalledExactlyOnceWith([...TOUR_PARTS])
  })

  it('ignores a press that comes with the pop-up, such as a double tap on Continue', () => {
    const onSeen = open([text, quiz])
    fireEvent.click(button(/^Continue/))
    fireEvent.click(inPopup(copy.skip))
    act(() => void vi.advanceTimersByTime(STOP_DELAY_MS - 1))
    fireEvent.click(inPopup(copy.skip))
    expect(named(copy.question.title)).toBeTruthy()
    expect(onSeen).not.toHaveBeenCalled()

    act(() => void vi.advanceTimersByTime(1))
    fireEvent.click(inPopup(copy.skip))
    noPopup()
    expect(onSeen).toHaveBeenCalledExactlyOnceWith([...TOUR_PARTS])
  })

  it('is offered on a part’s last stop while other parts are left', () => {
    open([quiz], ['opening'])
    expect(inPopup(copy.skip)).toBeTruthy()
  })

  it('is not offered when nothing is left to skip', () => {
    open([quiz], ['opening', 'puzzle'])
    expect(named(copy.question.title)).toBeTruthy()
    expect(within(popup()).queryByRole('button', { name: copy.skip })).toBeNull()
  })

  it('is still offered before the last stop when every other part was seen', () => {
    open([text], ['question', 'puzzle'], { opening })
    expect(inPopup(copy.skip)).toBeTruthy()
    press(copy.next)
    press(copy.next)
    expect(within(popup()).queryByRole('button', { name: copy.skip })).toBeNull()
  })
})

describe('the question and puzzle parts', () => {
  it('opens at a quiz card with only the question, and focus inside it', () => {
    const onSeen = open([text, quiz], ['opening'], { opening, initialIndex: 1 })
    expect(named(copy.question.title)).toBeTruthy()
    focusIsInside()
    // One stop needs no count.
    expect(popup().textContent).not.toContain(copy.count(1, 1))
    press(copy.done)
    noPopup()
    expect(onSeen).toHaveBeenCalledExactlyOnceWith(['question'])
    // Nothing held focus before, so it goes to the card, not to <body>.
    expect(document.activeElement).toBe(stage())
  })

  it('takes focus from the card reached with Continue, and gives it back', () => {
    open([text, quiz])
    button(/^Continue/).focus()
    fireEvent.click(button(/^Continue/))
    expect(named(copy.question.title)).toBeTruthy()
    focusIsInside()
    fireEvent.keyDown(focused(), { key: 'Escape' })
    noPopup()
    expect(document.activeElement).toBe(stage())
  })

  it('keeps focus inside under StrictMode, and gives it back', () => {
    render(
      <StrictMode>
        <Page blocks={[text, quiz]} seen={[]} onSeen={() => {}} extra={{ initialIndex: 1 }} />
      </StrictMode>,
    )
    focusIsInside()
    press(copy.done)
    expect(document.activeElement).toBe(stage())
  })

  it('shows each part once, however many cards need it', () => {
    open([quiz, { ...quiz, id: 'q2' }])
    press(copy.done)
    fireEvent.click(screen.getByRole('radio', { name: /second/ }))
    fireEvent.click(button(/^Check/))
    fireEvent.click(button(/^Continue/))
    noPopup()
  })

  it.each([
    ['typed gaps', typed, copy.puzzle.typed],
    ['choices', choices, copy.puzzle.choices],
    ['pieces', pieces, copy.puzzle.pieces],
  ])('has words for a puzzle with %s', (_, block, words) => {
    const onSeen = open([block])
    expect(named(copy.puzzle.title).textContent).toContain(words)
    press(copy.done)
    expect(onSeen).toHaveBeenCalledExactlyOnceWith(['puzzle'])
  })

  it('shows nothing on a puzzle that cannot be shown', () => {
    const onSeen = open([{ type: 'fill_blank_code', value: { template: '{{BLANK_1}}', solutions: {} } }])
    noPopup()
    expect(onSeen).not.toHaveBeenCalled()
  })

  it('shows and reports nothing when the control is not on the page', () => {
    const find = Element.prototype.querySelectorAll
    vi.spyOn(Element.prototype, 'querySelectorAll').mockImplementation(function (this: Element, selector: string) {
      return find.call(this, selector.includes('data-tour') ? 'no-such-element' : selector)
    } as typeof find)
    const onSeen = open([quiz])
    noPopup()
    expect(onSeen).not.toHaveBeenCalled()
  })

  it.each([
    [[text], ['opening'], { opening }],
    [[quiz], ['question'], {}],
    [[typed], ['puzzle'], {}],
  ] as [LessonBlock[], TourPart[], Extra][])('never shows a part already seen: %#', (blocks, seen, extra) => {
    open(blocks, seen, extra)
    noPopup()
  })

  it('shows nothing to a player given no tour', () => {
    open([quiz], [], { tour: undefined })
    noPopup()
  })
})

describe('while a pop-up is open', () => {
  it('is a modal dialog described by its words, drawn outside the player', () => {
    open([quiz])
    const dialog = named(copy.question.title)
    expect(dialog.getAttribute('aria-modal')).toBe('true')
    const described = document.getElementById(dialog.getAttribute('aria-describedby') ?? '')
    expect(described?.textContent).toBe(copy.question.body)
    expect(document.querySelector('.sp-player')?.contains(dialog)).toBe(false)
    expect(dialog.closest('[aria-hidden]')).toBeNull()
    expect(dialog.closest('.pz-vars')).not.toBeNull()
  })

  it('keeps Tab inside', () => {
    open([quiz])
    inPopup(copy.done).focus()
    fireEvent.keyDown(focused(), { key: 'Tab' })
    expect(document.activeElement).toBe(inPopup(copy.skip))
    fireEvent.keyDown(focused(), { key: 'Tab', shiftKey: true })
    expect(document.activeElement).toBe(inPopup(copy.done))
  })

  it('keeps the lesson’s shortcuts from acting behind it', () => {
    open([quiz])
    fireEvent.keyDown(focused(), { key: '2' })
    for (const option of screen.getAllByRole('radio')) expect(option.getAttribute('aria-checked')).toBe('false')
    press(copy.done)
    // And lets them act once it has gone.
    fireEvent.keyDown(focused(), { key: '2' })
    expect(screen.getByRole('radio', { name: /second/ }).getAttribute('aria-checked')).toBe('true')
  })

  it('does not press the player’s own button', () => {
    open([text], [], { opening })
    for (const mod of [{}, { ctrlKey: true }, { metaKey: true }]) {
      fireEvent.keyDown(focused(), { key: 'Enter', ...mod })
    }
    expect(screen.getByText('About this lesson')).toBeTruthy()
    expect(named(copy.dots.title)).toBeTruthy()
  })

  it('gives no puzzle hint and places no piece', () => {
    open([pieces])
    const hint = button(/hint/i).textContent
    fireEvent.keyDown(focused(), { key: 'h' })
    fireEvent.keyDown(focused(), { key: '1' })
    expect(button(/hint/i).textContent).toBe(hint)
    expect(screen.queryByRole('button', { name: /\(placed\)/ })).toBeNull()
  })

  it('ends on Escape without closing the tutor’s panel, wherever focus is', () => {
    open([text, quiz])
    fireEvent.click(button('Ask the tutor'))
    fireEvent.click(button(/^Continue/))
    expect(named(copy.question.title)).toBeTruthy()
    fireEvent.keyDown(document.body, { key: 'Escape' })
    expect(screen.queryByRole('dialog', { name: copy.question.title })).toBeNull()
    expect(screen.getByRole('dialog', { name: 'Tutor chat' })).toBeTruthy()
  })

  it('does nothing when the dimmed screen is pressed', () => {
    const onSeen = open([quiz])
    const dimmed = popup().parentElement as HTMLElement
    // Refused, so the press does not take focus out of the pop-up.
    expect(fireEvent.mouseDown(dimmed)).toBe(false)
    fireEvent.click(dimmed)
    expect(popup()).toBeTruthy()
    focusIsInside()
    expect(onSeen).not.toHaveBeenCalled()
  })

  it('does not run through the stops on a held Enter, nor on a double press', () => {
    open([text], [], { opening })
    // A held key's repeats would press the button: the browser is told not to.
    expect(fireEvent.keyDown(focused(), { key: 'Enter', repeat: true })).toBe(false)
    expect(fireEvent.keyDown(focused(), { key: ' ', repeat: true })).toBe(false)
    expect(fireEvent.keyDown(focused(), { key: 'Enter' })).toBe(true)

    press(copy.next)
    fireEvent.click(inPopup(copy.next))
    expect(named(copy.tutorAi.title)).toBeTruthy()
    press(copy.next)
    expect(named(copy.leave.title)).toBeTruthy()
  })
})

describe('placing', () => {
  /** Boxes by selector, in a 390x844 screen with a 60px header and a footer from 700. */
  const layout = (boxes: Record<string, [top: number, left: number, width: number, height: number]>) => {
    const all: typeof boxes = {
      '.tour': [0, 0, 390, 844],
      '[role="dialog"]': [0, 0, 350, 190],
      '.sp-header': [0, 0, 390, 60],
      '.sp-footer': [700, 0, 390, 144],
      ...boxes,
    }
    vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
      const key = Object.keys(all).find((selector) => this.matches(selector))
      const [top, left, width, height] = key ? all[key] : [0, 0, 0, 0]
      return new DOMRect(left, top, width, height)
    })
    return all
  }
  const scrolls = () => {
    const scroll = vi.fn()
    Element.prototype.scrollIntoView = scroll
    return scroll
  }
  afterEach(() => {
    // jsdom has none of its own.
    delete (Element.prototype as Partial<Element>).scrollIntoView
  })

  it('stands beside its control, and follows it when the page scrolls or resizes', () => {
    const scroll = scrolls()
    const boxes = layout({ '[data-tour="answers"]': [184, 16, 358, 180] })
    open([quiz])
    expect(popup().dataset.side).toBe('below')
    const top = parseFloat(popup().style.top)
    expect(top).toBeGreaterThan(184 + 180)
    expect(scroll).not.toHaveBeenCalled()

    boxes['[data-tour="answers"]'] = [84, 16, 358, 180]
    fireEvent.scroll(window)
    expect(parseFloat(popup().style.top)).toBe(top - 100)
    boxes['[data-tour="answers"]'] = [600, 16, 358, 180]
    fireEvent(window, new Event('resize'))
    expect(popup().dataset.side).toBe('above')
  })

  it('places again when its control or the pop-up changes size', () => {
    const watched = new Map<Element, () => void>()
    vi.stubGlobal(
      'ResizeObserver',
      class {
        constructor(private readonly told: (entries: unknown[]) => void) {}
        observe(element: Element) {
          watched.set(element, () => this.told([]))
        }
        disconnect() {}
      },
    )
    const boxes = layout({ '[data-tour="answers"]': [184, 16, 358, 180] })
    open([quiz])
    const top = parseFloat(popup().style.top)
    const answers = document.querySelector('[data-tour="answers"]') as Element
    boxes['[data-tour="answers"]'] = [184, 16, 358, 210]
    watched.get(answers)?.()
    expect(parseFloat(popup().style.top)).toBe(top + 30)
    expect(watched.has(popup())).toBe(true)
  })

  it('scrolls to a control that the talking tutor\'s strip covers', () => {
    const boxes = layout({ '[data-tour="answers"]': [100, 16, 358, 100] })
    const scroll = scrolls()
    open([quiz])
    // Below the 60px header, and nothing else is over the card.
    expect(scroll).not.toHaveBeenCalled()
    cleanup()
    boxes['.sp-column'] = [60, 0, 390, 120]
    const line = { card: 'q', when: 'opens' as const, text: 'Hi', marks: [], audio: '/a.mp3', starts: [0, 0.1], duration: 1, mouth: [] }
    open([quiz], [], { voice: { lines: [line], shared: [] } })
    expect(scroll).toHaveBeenCalledOnce()
  })

  it('covers the dots and their count with one highlight', () => {
    layout({ '.sp-progress': [22, 186, 150, 16], '.sp-count': [20, 346, 30, 20] })
    open([text], [], { opening })
    const { left, width } = (document.querySelector('.tour-spot') as HTMLElement).style
    expect(parseFloat(left)).toBeLessThan(186)
    expect(parseFloat(left) + parseFloat(width)).toBeGreaterThan(376)
  })

  /** A page that can scroll to `end`, its scrolling moving the control as a browser would. */
  const page = (boxes: ReturnType<typeof layout>, control: string, end: number, from = 0) => {
    let y = from
    const to = (next: number) => {
      const [top, ...rest] = boxes[control]
      const now = Math.max(0, Math.min(next, end))
      boxes[control] = [top + y - now, ...rest]
      y = now
    }
    vi.spyOn(window, 'scrollY', 'get').mockImplementation(() => y)
    vi.spyOn(document.documentElement, 'scrollHeight', 'get').mockReturnValue(844 + end)
    vi.spyOn(document.documentElement, 'clientHeight', 'get').mockReturnValue(844)
    vi.spyOn(window, 'scrollTo').mockImplementation(((options: ScrollToOptions) => to(options.top ?? 0)) as typeof window.scrollTo)
    const scroll = vi.fn(function (this: Element) {
      to(y + boxes[control][0] - 76)
    })
    Element.prototype.scrollIntoView = scroll
    return { scroll, at: () => y, to }
  }
  const answers = '[data-tour="answers"]'

  it('scrolls when that makes room for the control and the pop-up, and puts the page back on closing', () => {
    // 184 + 500 leaves no room below; from 76 there is.
    const { scroll, at } = page(layout({ [answers]: [184, 16, 358, 500] }), answers, 300, 20)
    open([quiz])
    expect(scroll).toHaveBeenCalledTimes(1)
    expect(at()).toBe(128)
    press(copy.done)
    expect(at()).toBe(20)
  })

  it.each([
    ['is too tall for both to fit', 700, 300],
    ['would fit, but the page cannot scroll that far', 500, 10],
  ])('leaves the card where it is when the control %s', (_, height, end) => {
    const { scroll, at } = page(layout({ [answers]: [184, 16, 358, height] }), answers, end)
    open([quiz])
    expect(popup().dataset.side).toBe('over')
    expect(scroll).not.toHaveBeenCalled()
    press(copy.done)
    expect(at()).toBe(0)
  })

  it('does not cover the header and the title to stand above a control in the card', () => {
    page(layout({ [answers]: [240, 16, 358, 700] }), answers, 300)
    open([quiz])
    expect(popup().dataset.side).toBe('over')
  })

  it('scrolls to a control wholly out of view, however tall', () => {
    const { scroll } = page(layout({ [answers]: [760, 16, 358, 900] }), answers, 1500)
    open([quiz])
    expect(scroll).toHaveBeenCalledTimes(1)
  })

  it('keeps the page still when focus goes back to the card', () => {
    const { at, to } = page(layout({ [answers]: [184, 16, 358, 700] }), answers, 300)
    // A browser scrolls to what takes focus, unless told not to.
    const focus = HTMLElement.prototype.focus
    vi.spyOn(HTMLElement.prototype, 'focus').mockImplementation(function (this: HTMLElement, options) {
      focus.call(this, options)
      if (this.classList.contains('sp-stage') && !options?.preventScroll) to(61)
    })
    open([text, quiz])
    fireEvent.click(button(/^Continue/))
    to(0)
    press(copy.done)
    expect(document.activeElement).toBe(stage())
    expect(at()).toBe(0)
  })

  it.each([
    ['at once under reduced motion', true, 'instant'],
    ['smoothly otherwise', false, 'smooth'],
  ])('scrolls a hidden control into view, %s', (_, reduced, behavior) => {
    reducedMotion = reduced
    const scroll = scrolls()
    layout({ '[data-tour="answers"]': [710, 16, 358, 180] })
    open([quiz])
    expect(scroll).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ behavior }))
  })
})

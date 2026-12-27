import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { StrictMode } from 'react'
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { api, apiRequest } from '../../utils/api'
import { START_DELAY_MS } from './startDelay'
import StepPlayer from './StepPlayer'
import { lessonCards, type LessonBlock, type LessonCard } from './lessonCards'
import { NO_HINTS, UPGRADE_NOTE } from './tutorMode'

vi.mock('../../utils/api', () => ({ api: { post: vi.fn(() => Promise.resolve()) }, apiRequest: vi.fn() }))

beforeAll(() => {
  const emptyRect = (): DOMRect => new DOMRect(0, 0, 0, 0)
  const emptyList = (): DOMRectList =>
    Object.assign([], { item: () => null }) as unknown as DOMRectList
  Range.prototype.getClientRects ??= emptyList
  Range.prototype.getBoundingClientRect ??= emptyRect
})

// Puzzle checks run at once under reduced motion; PuzzleStep.test.tsx covers the delay.
beforeEach(() => {
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches: query === '(prefers-reduced-motion: reduce)',
    media: query,
    addEventListener: () => {},
    removeEventListener: () => {},
  }))
})

afterEach(() => {
  vi.unstubAllGlobals()
})

const blocks: LessonBlock[] = [
  { type: 'text', value: '<p>Functions start with def.</p>' },
  {
    type: 'quiz',
    value: {
      question: 'Which keyword defines a function?',
      options: ['function', 'def'],
      correct_answer: 1,
      explanation: '<p><code>def</code> is short for define.</p><img src=x onerror="alert(1)">',
    },
  },
  {
    type: 'fill_blank_code',
    value: {
      title: 'Greet',
      template: 'def greet(name):\n    return {{BLANK_1}}',
      solutions: { '1': 'name' },
      ai_hints: { '1': '`name` is the parameter.' },
    },
  },
]

const renderReading = (bs: LessonBlock[]) => (
  <div data-testid="reading">{bs.map((b) => String(b.value)).join(' ')}</div>
)

function player(bs: LessonBlock[], onExit = () => {}, onComplete?: () => void, onBrokenFinished?: () => void) {
  return render(
    <StepPlayer
      cards={lessonCards(bs)}
      renderReading={renderReading}
      onExit={onExit}
      onComplete={onComplete}
      onBrokenFinished={onBrokenFinished}
    />,
  )
}

const progress = () => screen.getByRole('progressbar', { name: 'Lesson progress' })
const button = (name: string | RegExp) => screen.getByRole('button', { name })

describe('StepPlayer', () => {
  it('walks through reading, quiz and puzzle cards', () => {
    const onComplete = vi.fn()
    const onExit = vi.fn()
    player(blocks, onExit, onComplete)

    expect(screen.getByTestId('reading').textContent).toContain('Functions start with def.')
    expect(progress().getAttribute('aria-valuenow')).toBe('0')
    fireEvent.click(button(/^Continue/))

    // Quiz: wrong, then right.
    expect(progress().getAttribute('aria-valuenow')).toBe('1')
    expect(button(/^Check/).hasAttribute('disabled')).toBe(true)
    fireEvent.click(screen.getByRole('radio', { name: /function/ }))
    fireEvent.click(button(/^Check/))
    expect(screen.getByText('Not quite')).toBeTruthy()
    fireEvent.click(screen.getByRole('radio', { name: /def/ }))
    fireEvent.click(button(/^Check/))
    expect(screen.getByText('Correct')).toBeTruthy()
    expect(screen.getByText(/is short for define/)).toBeTruthy()
    // The rich-text explanation is sanitised.
    expect(document.querySelector('img[onerror]')).toBeNull()
    fireEvent.click(button(/^Continue/))

    // Puzzle: Check waits for the blank.
    expect(progress().getAttribute('aria-valuenow')).toBe('2')
    expect(screen.getByRole('heading', { name: 'Greet' })).toBeTruthy()
    // Not disabled: it keeps its colour and says why when pressed.
    expect(button(/^Check/).getAttribute('aria-disabled')).toBe('true')
    fireEvent.input(screen.getByRole('textbox', { name: 'Blank 1 of 1' }), { target: { value: 'name' } })
    expect(button(/^Check/).hasAttribute('aria-disabled')).toBe(false)
    fireEvent.click(button(/^Check/))
    expect(screen.getByText('Correct')).toBeTruthy()
    fireEvent.click(button(/^Continue/))

    // Completion.
    expect(screen.getByRole('heading', { name: 'Lesson complete' })).toBeTruthy()
    expect(onComplete).toHaveBeenCalledTimes(1)
    fireEvent.click(button('Back to the course'))
    expect(onExit).toHaveBeenCalledTimes(1)
  })

  it('chooses a quiz option with a digit key and runs the primary with Mod+Enter', () => {
    player([blocks[1]])
    fireEvent.keyDown(window, { key: '2' })
    expect(screen.getByRole('radio', { name: /def/ }).getAttribute('aria-checked')).toBe('true')
    fireEvent.keyDown(window, { key: 'Enter', ctrlKey: true })
    expect(screen.getByText('Correct')).toBeTruthy()
  })

  it('marks the checked answer with a cross or a tick, unseen by screen readers', () => {
    player([blocks[1]])
    const marks = () => [...document.querySelectorAll('.sp-option-mark')].map((m) => m.querySelector('svg')?.getAttribute('class') ?? '')
    fireEvent.click(screen.getByRole('radio', { name: 'function' }))
    expect(marks()).toEqual(['', ''])
    fireEvent.click(button(/^Check/))
    expect(marks()).toEqual([expect.stringContaining('lucide-x'), ''])
    fireEvent.click(screen.getByRole('radio', { name: 'def' }))
    expect(marks()).toEqual(['', ''])
    fireEvent.click(button(/^Check/))
    expect(marks()).toEqual(['', expect.stringContaining('lucide-check')])
    // The answer's name is its own words, mark or no mark.
    expect(screen.getByRole('radio', { name: 'def' }).querySelector('.sp-option-mark')?.getAttribute('aria-hidden')).toBe('true')
  })

  describe('with Mod+Enter held down', () => {
    /** False when the page stopped the browser's own action, as it must for every Mod+Enter. */
    const modEnter = (repeat = false) => fireEvent.keyDown(window, { key: 'Enter', ctrlKey: true, repeat })
    const cards: LessonCard[] = ['One', 'Two', 'Three'].map((value) => ({
      kind: 'reading',
      blocks: [{ type: 'text', value }],
    }))

    it('goes on by one card until the keys are released', () => {
      render(<StepPlayer cards={cards} renderReading={renderReading} onExit={() => {}} />)
      modEnter()
      expect(screen.getByTestId('reading').textContent).toBe('Two')
      // Still kept from the browser, or it would press the focused button.
      expect(modEnter(true)).toBe(false)
      expect(modEnter(true)).toBe(false)
      expect(screen.getByTestId('reading').textContent).toBe('Two')
      modEnter()
      expect(screen.getByTestId('reading').textContent).toBe('Three')
    })

    it('checks an answer without going on past what the check said', () => {
      player([blocks[1], blocks[0]])
      fireEvent.keyDown(window, { key: '2' })
      modEnter()
      modEnter(true)
      expect(screen.getByText('Correct')).toBeTruthy()
      modEnter()
      expect(screen.getByTestId('reading')).toBeTruthy()
    })
  })

  it('shows a notice for an empty lesson', () => {
    player([])
    expect(screen.getByText('This lesson has no content yet.')).toBeTruthy()
  })

  it('shows a broken puzzle’s error, lets the learner continue, but does not complete the lesson', () => {
    const onComplete = vi.fn()
    const onBrokenFinished = vi.fn()
    player(
      [{ type: 'fill_blank_code', value: { template: '{{BLANK_1}}', solutions: {} } }],
      () => {},
      onComplete,
      onBrokenFinished,
    )
    expect(screen.getByText("This puzzle can't be shown: BLANK_1 has no answer.")).toBeTruthy()
    const next = button(/^Continue/)
    expect(next.hasAttribute('disabled')).toBe(false)
    fireEvent.click(next)
    expect(screen.getByRole('heading', { name: 'Lesson not complete' })).toBeTruthy()
    expect(onComplete).not.toHaveBeenCalled()
    expect(onBrokenFinished).toHaveBeenCalledTimes(1)

    // The learner is not trapped on the finish screen: restarting opens the card again.
    fireEvent.click(button('Restart lesson'))
    expect(screen.getByText("This puzzle can't be shown: BLANK_1 has no answer.")).toBeTruthy()
    expect(progress().getAttribute('aria-valuenow')).toBe('0')

    // Reaching the end again withholds completion again.
    fireEvent.click(button(/^Continue/))
    expect(screen.getByRole('heading', { name: 'Lesson not complete' })).toBeTruthy()
    expect(onComplete).not.toHaveBeenCalled()
    expect(onBrokenFinished).toHaveBeenCalledTimes(2)
  })

  it('offers hints on a puzzle card, records them and still asks for Check', () => {
    const puzzle: LessonBlock = { ...blocks[2]!, id: 'blk-9' }
    render(
      <StepPlayer cards={lessonCards([puzzle])} renderReading={renderReading} onExit={() => {}} pageId={41} />,
    )
    const status = screen.getByRole('status')
    expect(status.textContent).toBe('')
    fireEvent.click(button(/^Hint · 3 left/))
    expect(status.textContent).toContain('Line 2: a 4-character answer.')
    expect(screen.getByText('Hints take no points. The third shows the answer.')).toBeTruthy()
    fireEvent.click(button(/^Hint · 2 left/))
    const show = button(/^Show answer/)
    show.focus()
    fireEvent.click(show)
    expect(screen.queryByRole('button', { name: /^(Hint|Show answer)/ })).toBeNull()
    const check = button(/^Check/) as HTMLButtonElement
    expect(document.activeElement).toBe(check)
    expect(check.disabled).toBe(false)
    fireEvent.click(check)
    expect(status.textContent).toContain('Correct')
    expect(vi.mocked(api.post).mock.calls.map((c) => c[1])).toEqual(
      [1, 2, 3].map((level) => ({ page_id: 41, puzzle_key: 'blk-9', level })),
    )
  })

  describe('reporting first tries', () => {
    const quiz: LessonBlock = { ...blocks[1]!, id: 'quiz-1' }
    const puzzle: LessonBlock = { ...blocks[2]!, id: 'puzzle-1' }
    const open = (bs: LessonBlock[]) => {
      const onFirstTry = vi.fn()
      render(
        <StrictMode>
          <StepPlayer cards={lessonCards(bs)} renderReading={renderReading} onExit={() => {}} onFirstTry={onFirstTry} />
        </StrictMode>,
      )
      return onFirstTry
    }

    it('reports a wrong first try once, not the right one after it', () => {
      const onFirstTry = open([quiz])
      fireEvent.click(screen.getByRole('radio', { name: 'function' }))
      expect(onFirstTry).not.toHaveBeenCalled()
      fireEvent.click(button(/^Check/))
      fireEvent.click(screen.getByRole('radio', { name: 'def' }))
      fireEvent.click(button(/^Check/))
      expect(screen.getByRole('status').textContent).toContain('Correct')
      expect(onFirstTry.mock.calls).toEqual([['quiz-1', false, false]])
    })

    it('reports each card, and says when a hint came before the try', () => {
      const onFirstTry = open([quiz, puzzle])
      fireEvent.click(screen.getByRole('radio', { name: 'def' }))
      fireEvent.click(button(/^Check/))
      fireEvent.click(button(/^Continue/))
      fireEvent.click(button(/^Hint · 3 left/))
      fireEvent.click(button(/^Hint · 2 left/))
      fireEvent.click(button(/^Show answer/))
      fireEvent.click(button(/^Check/))
      expect(onFirstTry.mock.calls).toEqual([
        ['quiz-1', true, false],
        ['puzzle-1', true, true],
      ])
    })

    it('reports nothing for a card the server could not know', () => {
      const onFirstTry = open([blocks[1]!])
      fireEvent.click(screen.getByRole('radio', { name: 'def' }))
      fireEvent.click(button(/^Check/))
      expect(onFirstTry).not.toHaveBeenCalled()
    })
  })

  describe('what a question to the tutor costs', () => {
    const lesson: LessonBlock[] = [
      { type: 'text', value: '<p>Functions start with def.</p>', id: 'read-1' },
      { ...blocks[1]!, id: 'quiz-1' },
    ]
    const note = (props: Partial<Parameters<typeof StepPlayer>[0]> = {}, onQuiz = true) => {
      render(
        <StepPlayer cards={lessonCards(lesson)} renderReading={renderReading} onExit={() => {}} pageId={41} {...props} />,
      )
      if (onQuiz) fireEvent.click(button(/^Continue/))
      fireEvent.click(button('Ask the tutor'))
      return screen.getByLabelText('Your question').getAttribute('aria-describedby')
    }
    const said = (id: string | null) => document.getElementById(id ?? '')?.textContent

    it('takes points off a quiz card of an unfinished lesson', () => {
      expect(said(note())).toBe('A question takes 2 points off this card. It keeps at least 4 of 10.')
    })

    it('is free on a reading card', () => {
      expect(said(note({}, false))).toBe('Asking here takes no points off this card.')
    })

    it('is free once the lesson is finished', () => {
      expect(said(note({ pointsSettled: true }))).toBe('Asking here takes no points off this card.')
    })

    it('says nothing about cost until it is known whether the lesson was finished', () => {
      expect(said(note({ pointsSettled: null }))).toBe('')
    })

    it('is free on a quiz the server cannot score, one with no block id', () => {
      lesson[1] = { ...blocks[1]! }
      try {
        expect(said(note())).toBe('Asking here takes no points off this card.')
      } finally {
        lesson[1] = { ...blocks[1]!, id: 'quiz-1' }
      }
    })

    it('remembers what the card is worth after a reload', () => {
      expect(said(note({ cardPoints: { 'quiz-1': 6 } }))).toBe('This card is now worth 6 of 10 points.')
    })
  })

  it('opens with the page’s own first card and closes with its extras', () => {
    const onComplete = vi.fn()
    render(
      <StepPlayer
        cards={lessonCards([{ type: 'text', value: '<p>Read this.</p>' }])}
        renderReading={renderReading}
        onExit={() => {}}
        onComplete={onComplete}
        fullScreen
        opening={<p>About this lesson</p>}
        closing={<a href="/next">Next lesson</a>}
      />,
    )
    expect(screen.getByText('About this lesson')).toBeTruthy()
    expect(progress().getAttribute('aria-valuetext')).toBe('Card 1 of 2')

    fireEvent.click(button(/start/i))
    expect(screen.queryByText('About this lesson')).toBeNull()
    expect(progress().getAttribute('aria-valuetext')).toBe('Card 2 of 2')
    expect(onComplete).not.toHaveBeenCalled()

    fireEvent.click(button(/continue/i))
    expect(screen.getByText('Lesson complete')).toBeTruthy()
    expect(screen.getByRole('link', { name: 'Next lesson' })).toBeTruthy()
    expect(onComplete).toHaveBeenCalledTimes(1)
  })

  // The column layout itself is container-query CSS (step-player.css), which jsdom does not lay out.
  it('marks the player while the tutor chat is open, so the chat can take its own column', () => {
    const { container } = render(
      <StepPlayer
        cards={lessonCards([{ type: 'text', value: '<p>Read this.</p>', id: 'read-1' }])}
        renderReading={renderReading}
        onExit={() => {}}
        pageId={41}
        fullScreen
      />,
    )
    const root = container.querySelector('.sp-player')!
    expect(root.classList.contains('sp-chat-open')).toBe(false)
    fireEvent.click(button('Ask the tutor'))
    expect(root.classList.contains('sp-chat-open')).toBe(true)
    fireEvent.click(button('Close the tutor chat'))
    expect(root.classList.contains('sp-chat-open')).toBe(false)
    fireEvent.click(button('Ask the tutor'))
    fireEvent.keyDown(document, { key: 'Escape' })
    expect(root.classList.contains('sp-chat-open')).toBe(false)
  })

  it('tells the chat column how tall the header is, as the header measures', () => {
    let measure: ResizeObserverCallback = () => {}
    vi.stubGlobal(
      'ResizeObserver',
      class {
        constructor(callback: ResizeObserverCallback) {
          measure = callback
        }
        observe() {}
        disconnect() {}
      },
    )
    const { container } = render(
      <StepPlayer cards={lessonCards([{ type: 'text', value: '<p>Read.</p>' }])} renderReading={renderReading} onExit={() => {}} fullScreen />,
    )
    const root = container.querySelector('.sp-player') as HTMLElement
    act(() => measure([{ borderBoxSize: [{ blockSize: 75, inlineSize: 1280 }] } as unknown as ResizeObserverEntry], {} as ResizeObserver))
    expect(root.style.getPropertyValue('--sp-head-h')).toBe('75px')
  })

  it('shows no upgrade note on a free course when an answer comes back as a hint', async () => {
    vi.mocked(apiRequest).mockResolvedValue({
      ok: true,
      status: 200,
      json: () => Promise.resolve({ say: 'Look at the loop.', mode: 'scripted' }),
    } as Response)
    render(
      <StepPlayer
        cards={lessonCards([{ type: 'text', value: '<p>Read.</p>', id: 'read-1' }])}
        renderReading={renderReading}
        onExit={() => {}}
        pageId={41}
        tutorMode="ai"
        courseIsFree
      />,
    )
    fireEvent.click(button('Ask the tutor'))
    fireEvent.change(screen.getByLabelText('Your question'), { target: { value: 'Help' } })
    fireEvent.submit(screen.getByLabelText('Your question').closest('form')!)
    await waitFor(() => expect(screen.getByRole('dialog', { name: 'Hints' })).toBeTruthy())
    expect(screen.queryByText(UPGRADE_NOTE)).toBeNull()
  })

  describe('the hints panel', () => {
    const exercise: LessonBlock = {
      type: 'interactive_exercise',
      value: { title: 'Try it', instructions: '<p>Go</p>', hints: ['Use def'] },
      id: 'x-1',
    }
    const puzzle: LessonBlock = { ...blocks[2]!, id: 'fill-1' }
    const quiz: LessonBlock = { ...blocks[1]!, id: 'quiz-1' }
    const mount = (lesson: LessonBlock[]) =>
      render(
        <StepPlayer cards={lessonCards(lesson)} renderReading={renderReading} onExit={() => {}} pageId={41} tutorMode="scripted" />,
      )
    const serverSays = (body: Record<string, unknown>) =>
      vi.mocked(apiRequest).mockResolvedValue({ ok: true, status: 200, json: () => Promise.resolve(body) } as Response)

    beforeEach(() => vi.mocked(apiRequest).mockReset())

    it('says a reading card has no hints, from the page data alone', () => {
      mount([{ type: 'text', value: '<p>Functions start with def.</p>', id: 'read-1' }, puzzle])
      fireEvent.click(button('Hints'))
      expect(screen.getByRole('dialog', { name: 'Hints' }).textContent).toContain(NO_HINTS)
      expect(screen.queryByRole('button', { name: /^(Show a hint|Next hint)$/ })).toBeNull()
      expect(document.querySelector('.sp-chat-hint')).toBeNull()
    })

    it('asks the server on a card whose block stores hints', async () => {
      serverSays({ say: 'Use def', mode: 'scripted', hint: true, hints_left: 1 })
      mount([exercise, puzzle])
      fireEvent.click(button('Hints'))
      fireEvent.click(button('Show a hint'))
      await waitFor(() => expect(screen.getByRole('log').textContent).toContain('Tutor: Use def'))
      const sent = vi.mocked(apiRequest).mock.calls.at(-1)?.[1] as RequestInit | undefined
      expect(String(sent?.body)).toContain('"card_key":"x-1"')
    })

    it('offers the hints of an exercise further down a card that opens with a heading, keyed by the heading', async () => {
      serverSays({ say: 'Use def', mode: 'scripted', hint: true, hints_left: 0 })
      mount([
        { type: 'heading', value: 'Functions', id: 'h-1' },
        { type: 'text', value: '<p>Read</p>', id: 't-1' },
        exercise,
        puzzle,
      ])
      fireEvent.click(button('Hints'))
      expect(screen.getByRole('dialog', { name: 'Hints' }).textContent).not.toContain(NO_HINTS)
      fireEvent.click(button('Show a hint'))
      await waitFor(() => expect(screen.getByRole('log').textContent).toContain('Tutor: Use def'))
      const sent = vi.mocked(apiRequest).mock.calls.at(-1)?.[1] as RequestInit | undefined
      expect(String(sent?.body)).toContain('"card_key":"h-1"')
    })

    it('copies a hint once under StrictMode', () => {
      render(
        <StrictMode>
          <StepPlayer cards={lessonCards([puzzle])} renderReading={renderReading} onExit={() => {}} pageId={41} tutorMode="scripted" />
        </StrictMode>,
      )
      fireEvent.click(button('Hints'))
      fireEvent.click(screen.getByRole('dialog', { name: 'Hints' }).querySelector<HTMLButtonElement>('.sp-chat-hint')!)
      expect(screen.getByRole('log').querySelectorAll('.sp-chat-tutor')).toHaveLength(1)
    })

    it("walks a puzzle card's own hints, asking the server nothing", () => {
      mount([quiz, puzzle])
      fireEvent.click(screen.getByRole('radio', { name: /def/ }))
      fireEvent.click(button(/^Check/))
      fireEvent.click(button(/^Continue/))
      fireEvent.click(button('Hints'))
      const hint = screen.getByRole('dialog', { name: 'Hints' }).querySelector<HTMLButtonElement>('.sp-chat-hint')!
      expect(hint.textContent).toBe('Hint · 3 left')
      fireEvent.click(hint)
      expect(screen.getByRole('log').textContent).toContain('Line 2: a 4-character answer.')
      expect(apiRequest).not.toHaveBeenCalled()
    })

    it("names each new card in the log's divider: its title, else its number as the header counts", async () => {
      serverSays({ say: 'Use def', mode: 'scripted', hint: true, hints_left: 1 })
      mount([exercise, quiz, puzzle])
      fireEvent.click(button('Hints'))
      fireEvent.click(button('Show a hint'))
      await waitFor(() => expect(screen.getByRole('log').textContent).toContain('Use def'))
      fireEvent.click(button(/^Continue/))
      expect(screen.getByRole('log').querySelector('.sp-chat-divider')?.textContent).toBe('Card 2')
      fireEvent.click(screen.getByRole('radio', { name: /def/ }))
      fireEvent.click(button(/^Check/))
      fireEvent.click(button(/^Continue/))
      expect(screen.getByRole('log').querySelector('.sp-chat-divider')?.textContent).toBe('Greet')
    })
  })

  it('gives the card its full width on the finished screen, where no chat is drawn', () => {
    const { container } = render(
      <StepPlayer
        cards={lessonCards([{ type: 'text', value: '<p>Read this.</p>', id: 'read-1' }])}
        renderReading={renderReading}
        onExit={() => {}}
        pageId={41}
        fullScreen
      />,
    )
    fireEvent.click(button('Ask the tutor'))
    fireEvent.click(button(/continue/i))
    expect(screen.getByText('Lesson complete')).toBeTruthy()
    expect(container.querySelector('.sp-player')!.classList.contains('sp-chat-open')).toBe(false)
  })

  it('gives a way out of an empty lesson when it fills the screen', () => {
    const onExit = vi.fn()
    render(<StepPlayer cards={[]} renderReading={renderReading} onExit={onExit} fullScreen />)
    fireEvent.click(button('Back to the course'))
    expect(onExit).toHaveBeenCalledTimes(1)
  })

  describe('header', () => {
    const five: LessonCard[] = Array.from({ length: 5 }, (_, i) => ({
      kind: 'reading',
      blocks: [{ type: 'text', value: `<p>Card ${i}</p>` }],
    }))
    const header = (extra: { courseTitle?: string; lessonTitle?: string } = {}) => {
      const view = render(
        <StepPlayer cards={five} renderReading={renderReading} onExit={() => {}} {...extra} />,
      )
      fireEvent.click(button(/^Continue/))
      return view
    }

    it('shows crumbs and count', () => {
      const { container } = header({ courseTitle: 'Python', lessonTitle: 'Loops' })
      const head = container.querySelector('.sp-header') as HTMLElement
      expect(head.textContent).toContain('Python')
      expect(head.textContent).toContain('Loops')
      expect(screen.getByText('Card 2 of 5')).toBeTruthy()
      expect(screen.getByText('2/5').getAttribute('aria-hidden')).toBe('true')
    })

    it('close button is named Leave the lesson', () => {
      header()
      expect(screen.getByRole('button', { name: 'Leave the lesson' })).toBeTruthy()
    })

    it('trace marks done, current and future', () => {
      const { container } = header()
      expect(container.querySelectorAll('.sp-dot-done')).toHaveLength(1)
      expect(container.querySelectorAll('.sp-dot-now')).toHaveLength(1)
      expect(container.querySelectorAll('.sp-dot:not(.sp-dot-done):not(.sp-dot-now)')).toHaveLength(3)
      container.querySelectorAll('.sp-dot').forEach((d) => expect(d.getAttribute('aria-hidden')).toBe('true'))
      expect(progress().getAttribute('aria-valuetext')).toBe('Card 2 of 5')
      expect(progress().getAttribute('aria-valuenow')).toBe('1')
    })

    it('has no crumbs without titles', () => {
      const { container } = header()
      expect(container.querySelector('.sp-crumbs')).toBeNull()
    })
  })
})

describe('StepPlayer resuming', () => {
  const cards = lessonCards(blocks)
  const open = (props: Partial<Parameters<typeof StepPlayer>[0]> = {}) =>
    render(<StepPlayer cards={cards} renderReading={renderReading} onExit={() => {}} {...props} />)

  it('opens at the initial card', () => {
    open({ initialIndex: 1 })
    expect(progress().getAttribute('aria-valuenow')).toBe('1')
    expect(screen.getByText('Which keyword defines a function?')).toBeTruthy()
  })

  it('clamps an initial card past the end to the last card, never the finished screen', () => {
    const onComplete = vi.fn()
    open({ initialIndex: 99, onComplete })
    expect(progress().getAttribute('aria-valuenow')).toBe(String(cards.length - 1))
    expect(onComplete).not.toHaveBeenCalled()
  })

  it.each([
    ['a full-screen lesson brings its top into view', true],
    ['an embedded player only takes focus', false],
  ])('at a new card, %s', (_, fullScreen) => {
    const brought = vi.fn(function (this: Element) {
      expect(this).toBe(screen.getByRole('group', { name: 'Lesson card' }))
    })
    Element.prototype.scrollIntoView = brought
    const focus = vi.spyOn(HTMLElement.prototype, 'focus')
    try {
      open({ fullScreen })
      expect(brought).not.toHaveBeenCalled()
      fireEvent.click(button(/^Continue/))
      expect(document.activeElement).toBe(screen.getByRole('group', { name: 'Lesson card' }))
      expect(focus.mock.lastCall?.[0]?.preventScroll ?? false).toBe(fullScreen)
      expect(brought.mock.calls).toEqual(fullScreen ? [[{ block: 'start' }]] : [])
    } finally {
      // jsdom has none of its own.
      delete (Element.prototype as Partial<Element>).scrollIntoView
      focus.mockRestore()
    }
  })

  it('reports each card moved to, but not the first one shown', () => {
    const onIndexChange = vi.fn()
    open({ initialIndex: 0, onIndexChange })
    expect(onIndexChange).not.toHaveBeenCalled()
    fireEvent.click(button(/^Continue/))
    expect(onIndexChange).toHaveBeenCalledTimes(1)
    expect(onIndexChange).toHaveBeenLastCalledWith(1)
  })

  it('does not report the first card under StrictMode', () => {
    const onIndexChange = vi.fn()
    render(
      <StrictMode>
        <StepPlayer cards={cards} renderReading={renderReading} onExit={() => {}} initialIndex={1} onIndexChange={onIndexChange} />
      </StrictMode>,
    )
    expect(onIndexChange).not.toHaveBeenCalled()
  })

  it('counts saved places in the lesson\u2019s own cards when an opening card leads', () => {
    const onIndexChange = vi.fn()
    open({ opening: <p>About this lesson</p>, initialIndex: 1, onIndexChange })
    // Skips the opening card: lesson card 1 is step 2 of the bar.
    expect(screen.queryByText('About this lesson')).toBeNull()
    expect(progress().getAttribute('aria-valuenow')).toBe('2')
    expect(screen.getByText('Which keyword defines a function?')).toBeTruthy()
    expect(onIndexChange).not.toHaveBeenCalled()
  })

  it('shows the opening card first when there is no saved place', () => {
    const onIndexChange = vi.fn()
    open({ opening: <p>About this lesson</p>, onIndexChange })
    expect(screen.getByText('About this lesson')).toBeTruthy()
    fireEvent.click(button(/start/i))
    expect(onIndexChange).toHaveBeenLastCalledWith(0)
    fireEvent.click(button(/^Continue/))
    expect(onIndexChange).toHaveBeenLastCalledWith(1)
  })

  describe('with a chapter card before the opening card', () => {
    const five: LessonCard[] = Array.from({ length: 5 }, (_, i) => ({
      kind: 'reading',
      blocks: [{ type: 'text', value: `<p>Card ${i}</p>` }],
    }))
    const both = { cards: five, chapterIntro: <p>About this chapter</p>, opening: <p>About this lesson</p> }
    /** Longer than Start waits after the chapter card's Continue. */
    const pause = () => act(() => void vi.advanceTimersByTime(START_DELAY_MS))
    // Only the player's clock: the timers testing-library waits with stay real.
    beforeEach(() => void vi.useFakeTimers({ toFake: ['performance'] }))
    afterEach(() => void vi.useRealTimers())

    it('ignores a Start that follows Continue at once, by press or by keys', () => {
      open(both)
      fireEvent.click(button(/^Continue/))
      fireEvent.click(button(/^Start/))
      fireEvent.keyDown(window, { key: 'Enter', metaKey: true })
      expect(screen.getByText('About this lesson')).toBeTruthy()
      // Nothing to see: the button is not switched off while it waits.
      expect(button(/^Start/).hasAttribute('disabled')).toBe(false)
      expect(button(/^Start/).hasAttribute('aria-disabled')).toBe(false)

      act(() => void vi.advanceTimersByTime(START_DELAY_MS - 1))
      fireEvent.click(button(/^Start/))
      expect(screen.getByText('About this lesson')).toBeTruthy()

      act(() => void vi.advanceTimersByTime(1))
      fireEvent.click(button(/^Start/))
      expect(screen.getByTestId('reading').textContent).toContain('Card 0')
    })

    it('starts at once when no chapter card came before', () => {
      open({ cards: five, opening: <p>About this lesson</p> })
      fireEvent.click(button(/^Start/))
      expect(screen.getByTestId('reading').textContent).toContain('Card 0')
    })

    it('shows the chapter card, then the opening card, then the lesson, each one step', () => {
      const onIndexChange = vi.fn()
      open({ ...both, onIndexChange })
      expect(screen.getByText('About this chapter')).toBeTruthy()
      expect(screen.queryByText('About this lesson')).toBeNull()
      expect(progress().getAttribute('aria-valuetext')).toBe('Card 1 of 7')

      fireEvent.click(button(/^Continue/))
      expect(screen.queryByText('About this chapter')).toBeNull()
      expect(screen.getByText('About this lesson')).toBeTruthy()
      expect(progress().getAttribute('aria-valuetext')).toBe('Card 2 of 7')
      // Neither leading card is one of the lesson's own, so no place is saved for it.
      expect(onIndexChange).not.toHaveBeenCalled()

      pause()
      fireEvent.click(button(/^Start/))
      expect(screen.getByTestId('reading').textContent).toContain('Card 0')
      expect(progress().getAttribute('aria-valuetext')).toBe('Card 3 of 7')
      expect(onIndexChange).toHaveBeenCalledTimes(1)
      expect(onIndexChange).toHaveBeenLastCalledWith(0)
    })

    it('opens a saved place at that lesson card and still counts the lesson’s own cards', () => {
      const onIndexChange = vi.fn()
      open({ ...both, initialIndex: 3, onIndexChange })
      expect(screen.queryByText('About this chapter')).toBeNull()
      expect(screen.getByTestId('reading').textContent).toContain('Card 3')
      expect(progress().getAttribute('aria-valuenow')).toBe('5')
      expect(onIndexChange).not.toHaveBeenCalled()

      fireEvent.click(button(/^Continue/))
      expect(onIndexChange).toHaveBeenLastCalledWith(4)
    })

    it('finishes only after the lesson’s last card', () => {
      const onComplete = vi.fn()
      open({ ...both, cards: five.slice(0, 1), onComplete })
      fireEvent.click(button(/^Continue/))
      pause()
      fireEvent.click(button(/^Start/))
      expect(onComplete).not.toHaveBeenCalled()
      fireEvent.click(button(/^Continue/))
      expect(onComplete).toHaveBeenCalledTimes(1)
    })

    it('restarts at the chapter card', () => {
      const onIndexChange = vi.fn()
      open({ ...both, cards: [{ kind: 'broken', error: 'Not shown.' }], onIndexChange })
      fireEvent.click(button(/^Continue/))
      pause()
      fireEvent.click(button(/^Start/))
      fireEvent.click(button(/^Continue/))
      onIndexChange.mockClear()

      fireEvent.click(button('Restart lesson'))
      expect(screen.getByText('About this chapter')).toBeTruthy()
      expect(onIndexChange).toHaveBeenCalledTimes(1)
      expect(onIndexChange).toHaveBeenLastCalledWith(0)
    })

    it('works without an opening card', () => {
      const onIndexChange = vi.fn()
      open({ cards: five, chapterIntro: <p>About this chapter</p>, onIndexChange })
      expect(progress().getAttribute('aria-valuetext')).toBe('Card 1 of 6')
      fireEvent.click(button(/^Continue/))
      expect(screen.getByTestId('reading').textContent).toContain('Card 0')
      expect(onIndexChange).toHaveBeenLastCalledWith(0)
    })

    it('leaves it out of a lesson with no cards', () => {
      open({ ...both, cards: [] })
      expect(screen.getByText('About this lesson')).toBeTruthy()
      expect(screen.queryByText('About this chapter')).toBeNull()
    })
  })

  describe('with an intro film', () => {
    const introVideo = { title: 'Hello', src: '/media/a.mp4', poster: '/media/a.jpg', captions: '/media/a.vtt', transcript: ['Said.'] }
    const play = vi.fn(() => Promise.resolve())
    const pause = () => act(() => void vi.advanceTimersByTime(START_DELAY_MS))
    beforeEach(() => {
      play.mockClear()
      vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener: () => {}, removeEventListener: () => {} }))
      vi.spyOn(HTMLMediaElement.prototype, 'play').mockImplementation(play)
      vi.useFakeTimers({ toFake: ['performance'] })
    })
    afterEach(() => {
      vi.useRealTimers()
      vi.unstubAllGlobals()
      vi.restoreAllMocks()
    })

    it('plays it after Start, can be skipped, and saves no place for it', () => {
      const onIndexChange = vi.fn()
      open({ opening: <p>About this lesson</p>, introVideo, onIndexChange })
      expect(screen.queryByLabelText('Hello')).toBeNull()
      fireEvent.click(button(/^Start/))
      expect(screen.getByLabelText('Hello')).toBeTruthy()
      expect(play).toHaveBeenCalled()
      expect(progress().getAttribute('aria-valuetext')).toMatch(/^Card 2 of/)
      expect(onIndexChange).not.toHaveBeenCalled()

      // A double press on Start does not skip the film.
      fireEvent.click(button(/^Skip/))
      expect(screen.getByLabelText('Hello')).toBeTruthy()
      pause()
      fireEvent.click(button(/^Skip/))
      expect(screen.queryByLabelText('Hello')).toBeNull()
      expect(onIndexChange).toHaveBeenLastCalledWith(0)
    })

    it('says Continue once the film has ended, or when it fails', () => {
      const { unmount } = open({ opening: <p>About this lesson</p>, introVideo })
      fireEvent.click(button(/^Start/))
      fireEvent.ended(screen.getByLabelText('Hello'))
      expect(button(/^Continue/)).toBeTruthy()
      unmount()
      open({ opening: <p>About this lesson</p>, introVideo })
      fireEvent.click(button(/^Start/))
      fireEvent.error(screen.getByLabelText('Hello'))
      expect(screen.getByText(/can't be played right now/)).toBeTruthy()
      expect(button(/^Continue/)).toBeTruthy()
    })

    it('leaves it out for a learner who resumes', () => {
      open({ opening: <p>About this lesson</p>, introVideo, initialIndex: 1 })
      expect(screen.queryByLabelText('Hello')).toBeNull()
      expect(play).not.toHaveBeenCalled()
    })
  })

  it('says progress is saved on the close button only when it is', () => {
    const { unmount } = open()
    expect(button('Leave the lesson')).toBeTruthy()
    unmount()
    open({ progressSaved: true })
    expect(button('Leave the lesson. Your progress is saved')).toBeTruthy()
  })
})

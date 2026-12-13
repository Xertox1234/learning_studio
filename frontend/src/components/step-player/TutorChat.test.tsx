import { StrictMode, useState } from 'react'
import { act, fireEvent, render as rtlRender, screen, waitFor, within, type RenderOptions } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { fromFillBlankBlock, HintButton, PuzzleCard, usePuzzle, type PuzzleSpec } from '../puzzle'
import { recordHint } from '../puzzle/recordHint'
import type { Character } from '../tutor'
import { askTutor, type TutorAnswer, type TutorTarget } from './askTutor'
import StepFooter from './StepFooter'
import { StepTutorProvider } from './StepTutor'
import { HINTS_END, NO_HINTS, UPGRADE_NOTE } from './tutorMode'

vi.mock('../../utils/api', async (original) => ({
  ...(await original<typeof import('../../utils/api')>()),
  api: { post: vi.fn(() => Promise.resolve()) },
}))
// Counted, so a panel hint is seen to be recorded once.
vi.mock('../puzzle/recordHint', () => ({ recordHint: vi.fn() }))

// CodeMirror measures text; jsdom has no layout.
beforeAll(() => {
  const emptyRect = (): DOMRect => new DOMRect(0, 0, 0, 0)
  const emptyList = (): DOMRectList => Object.assign([], { item: () => null }) as unknown as DOMRectList
  Range.prototype.getClientRects ??= emptyList
  Range.prototype.getBoundingClientRect ??= emptyRect
})

// The real robot needs WebGL; this stand-in records what it was told to show.
const avatarProps = vi.fn()
vi.mock('../tutor', async (original) => ({
  ...(await original<typeof import('../tutor')>()),
  TutorAvatar: (props: { expression: string; gesture?: { name: string; id: number }; character?: string }) => {
    avatarProps(props)
    return <div data-testid="robot" />
  },
}))
vi.mock('./askTutor', async (original) => ({
  ...(await original<typeof import('./askTutor')>()),
  askTutor: vi.fn(),
}))
const ask = vi.mocked(askTutor)

// The upgrade note holds a router Link, so every render sits in a router.
const render = (ui: React.ReactElement, options?: RenderOptions) =>
  rtlRender(ui, { wrapper: MemoryRouter, ...options })

const reply = (fields: Partial<Extract<TutorAnswer, { ok: true }>> = {}): TutorAnswer => ({
  ok: true,
  say: 'Look at the `for` line.',
  expression: 'wink',
  gesture: 'point',
  remaining: 40,
  cardPoints: null,
  mode: 'ai',
  last: false,
  closing: false,
  ...fields,
})
const shown = () => avatarProps.mock.calls.at(-1)?.[0]

const check = vi.fn()
function lesson(cardKey = 'card-1', footerKey = 'a', costsPoints = false) {
  return (
    <StepTutorProvider chat={{ pageId: 7, cardKey, costsPoints }}>
      <StepFooter key={footerKey} status="answering" explanation={null} primary={{ label: 'Check', enabled: true, run: check }} />
    </StepTutorProvider>
  )
}

// Any hint button, the panel's or a card's (not the "Hints" trigger or "Close hints").
const HINT_BUTTON = /^(Show a hint|Next hint|Hint · \d left|Show answer)$/

// The trigger is "Ask the tutor" with the AI and "Hints" in hint mode.
async function openChat() {
  const user = userEvent.setup()
  await user.click(screen.getByRole('button', { name: /^(Ask the tutor|Hints)$/ }))
  return user
}

const greet = ((): PuzzleSpec => {
  const parsed = fromFillBlankBlock({ template: 'print({{BLANK_1}})', solutions: { '1': 'name' } })
  if (!parsed.ok) throw new Error(parsed.error)
  return parsed.spec
})()

/** A puzzle card as PuzzleStep draws it: the card, and a footer with its Hint button, the robot and the hint's words. */
function PuzzleCardWithFooter({ spec = greet }: { spec?: PuzzleSpec }) {
  const puzzle = usePuzzle(spec, { pageId: 7, puzzleKey: 'p1' })
  return (
    <>
      <PuzzleCard puzzle={puzzle} spec={spec} isDark={false} onEnter={() => {}} />
      <StepFooter
        status={puzzle.status === 'correct' ? 'correct' : 'answering'}
        explanation={null}
        primary={{ label: 'Check', enabled: puzzle.complete, run: () => puzzle.check() }}
        message={puzzle.hintMessage || undefined}
        aside={<HintButton puzzle={puzzle} />}
        puzzle={puzzle}
      />
    </>
  )
}

describe('the tutor chat above the robot', () => {
  beforeEach(() => {
    ask.mockReset()
    ask.mockResolvedValue(reply())
    check.mockClear()
    avatarProps.mockClear()
  })

  it('has no chat button without a lesson to ask about', () => {
    render(
      <StepTutorProvider>
        <StepFooter status="answering" explanation={null} primary={{ label: 'Check', enabled: true, run: check }} />
      </StepTutorProvider>,
    )
    expect(screen.queryByRole('button', { name: 'Ask the tutor' })).toBeNull()
  })

  it('opens with the question box focused and closes on Escape, back to the button', async () => {
    render(lesson())
    const button = screen.getByRole('button', { name: 'Ask the tutor' })
    expect(button.getAttribute('aria-expanded')).toBe('false')
    const user = await openChat()
    expect(screen.getByRole('dialog', { name: 'Tutor chat' })).toBeTruthy()
    expect(document.activeElement).toBe(screen.getByLabelText('Your question'))
    await user.keyboard('{Escape}')
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(document.activeElement).toBe(button)
  })

  it('sends the question for the card and shows the reply, with code marked up', async () => {
    render(lesson('quiz-9'))
    const user = await openChat()
    await user.type(screen.getByLabelText('Your question'), 'Why a colon?{Enter}')
    expect(ask).toHaveBeenCalledWith(expect.objectContaining({ pageId: 7, cardKey: 'quiz-9' }), 'Why a colon?')
    const log = screen.getByRole('log')
    await waitFor(() => expect(log.textContent).toContain('Tutor: Look at the for line.'))
    expect(log.textContent).toContain('You: Why a colon?')
    expect(log.querySelector('code')?.textContent).toBe('for')
    expect((screen.getByLabelText('Your question') as HTMLInputElement).value).toBe('')
  })

  it('shows the robot thinking, then the face and gesture of the reply', async () => {
    let finish: (answer: TutorAnswer) => void = () => {}
    ask.mockReturnValue(new Promise((resolve) => (finish = resolve)))
    render(lesson())
    const user = await openChat()
    await user.type(screen.getByLabelText('Your question'), 'Help{Enter}')
    expect(screen.getByText('Thinking…')).toBeTruthy()
    expect(shown().expression).toBe('thinking')
    expect((screen.getByRole('button', { name: 'Send' }) as HTMLButtonElement).disabled).toBe(true)
    const thinkingId = shown().gesture.id
    finish(reply())
    await waitFor(() => expect(shown().expression).toBe('wink'))
    expect(shown().gesture.name).toBe('point')
    expect(shown().gesture.id).not.toBe(thinkingId)
    expect(screen.queryByText('Thinking…')).toBeNull()
  })

  it('shows a failure and hands the question back', async () => {
    ask.mockResolvedValue({ ok: false, error: 'The tutor is resting.', remaining: null })
    render(lesson())
    const user = await openChat()
    await user.type(screen.getByLabelText('Your question'), 'Help{Enter}')
    expect((await screen.findByRole('alert')).textContent).toBe('The tutor is resting.')
    expect((screen.getByLabelText('Your question') as HTMLInputElement).value).toBe('Help')
    // Sending again must not show the question twice.
    expect(screen.getByRole('log').textContent).not.toContain('Help')
  })

  it('does not send an empty question', async () => {
    render(lesson())
    const user = await openChat()
    await user.type(screen.getByLabelText('Your question'), '   {Enter}')
    expect(ask).not.toHaveBeenCalled()
  })

  it('sends on Mod+Enter without running Check', async () => {
    render(lesson())
    const user = await openChat()
    await user.type(screen.getByLabelText('Your question'), 'Help')
    await user.keyboard('{Control>}{Enter}{/Control}')
    expect(ask).toHaveBeenCalledTimes(1)
    expect(check).not.toHaveBeenCalled()
  })

  it('keeps the conversation open when the next card draws a new footer', async () => {
    const { rerender } = render(lesson('card-1', 'a'))
    const user = await openChat()
    await user.type(screen.getByLabelText('Your question'), 'Help{Enter}')
    await screen.findByText(/Look at the/)
    rerender(lesson('card-2', 'b'))
    expect(screen.getByRole('log').textContent).toContain('You: Help')
    await user.type(screen.getByLabelText('Your question'), 'More{Enter}')
    expect(ask).toHaveBeenLastCalledWith(expect.objectContaining({ pageId: 7, cardKey: 'card-2' }), 'More')
  })

  it('closes on Escape from the card too, and leaves focus where it was', async () => {
    render(lesson())
    const user = await openChat()
    const check = screen.getByRole('button', { name: /Check/ })
    check.focus()
    await user.keyboard('{Escape}')
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(document.activeElement).toBe(check)
  })

  it('keeps focus in the question box after Send is pressed', async () => {
    render(lesson())
    const user = await openChat()
    await user.type(screen.getByLabelText('Your question'), 'Help')
    await user.click(screen.getByRole('button', { name: 'Send' }))
    expect(document.activeElement).toBe(screen.getByLabelText('Your question'))
  })

  it('speaks a reply that arrives after the panel was closed', async () => {
    let finish: (answer: TutorAnswer) => void = () => {}
    ask.mockReturnValue(new Promise((resolve) => (finish = resolve)))
    render(lesson())
    const user = await openChat()
    await user.type(screen.getByLabelText('Your question'), 'Help{Enter}')
    await user.keyboard('{Escape}')
    finish(reply({ say: 'Try the loop.' }))
    await waitFor(() => expect(document.querySelector('.sp-tutor-heard')?.textContent).toBe('Tutor: Try the loop.'))
  })

  it('does not repeat a reply that was read in the open panel', async () => {
    render(lesson())
    const user = await openChat()
    await user.type(screen.getByLabelText('Your question'), 'Help{Enter}')
    await screen.findByText(/Look at the/)
    await user.keyboard('{Escape}')
    expect(document.querySelector('.sp-tutor-heard')?.textContent).toBe('')
  })

  it('drops an error when the learner moves to another card', async () => {
    ask.mockResolvedValue({ ok: false, error: 'The tutor is resting.', remaining: null })
    const { rerender } = render(lesson('card-1', 'a'))
    const user = await openChat()
    await user.type(screen.getByLabelText('Your question'), 'Help{Enter}')
    await screen.findByRole('alert')
    rerender(lesson('card-2', 'b'))
    expect(screen.queryByRole('alert')).toBeNull()
  })

  it('says what a question costs before it is sent, then what the card is worth', async () => {
    ask.mockResolvedValue(reply({ cardPoints: 8 }))
    const { rerender } = render(lesson('quiz-1', 'a', true))
    const user = await openChat()
    expect(screen.getByText('A question takes 2 points off this card. It keeps at least 4 of 10.')).toBeTruthy()
    expect(screen.getByLabelText('Your question').getAttribute('aria-describedby')).toBe(
      screen.getByText(/A question takes 2 points/).id,
    )
    await user.type(screen.getByLabelText('Your question'), 'Help{Enter}')
    expect(await screen.findByText('This card is now worth 8 of 10 points.')).toBeTruthy()
    // The next quiz starts at full points again; a reading card is free.
    rerender(lesson('quiz-2', 'b', true))
    expect(screen.getByText(/A question takes 2 points/)).toBeTruthy()
    rerender(lesson('text-3', 'c', false))
    expect(screen.getByText('Asking here takes no points off this card.')).toBeTruthy()
  })

  it('says when few messages are left, in a status that was already there to be heard', async () => {
    ask.mockResolvedValue(reply({ remaining: 1 }))
    render(lesson())
    const user = await openChat()
    // A live region added together with its words is often not read out.
    const note = document.querySelector('.sp-chat-remaining')
    expect(note?.getAttribute('role')).toBe('status')
    expect(note?.textContent).toBe('')
    await user.type(screen.getByLabelText('Your question'), 'Help{Enter}')
    expect(await screen.findByText('1 tutor message left today')).toBe(note)
  })

  it('counts down the messages left after a failure too', async () => {
    ask.mockResolvedValue({ ok: false, error: 'The tutor is resting.', remaining: 2 })
    render(lesson())
    const user = await openChat()
    await user.type(screen.getByLabelText('Your question'), 'Help{Enter}')
    expect(await screen.findByText('2 tutor messages left today')).toBeTruthy()
  })

  it('says how few messages are left with a reply that arrives while the panel is closed', async () => {
    let finish: (answer: TutorAnswer) => void = () => {}
    ask.mockReturnValue(new Promise((resolve) => (finish = resolve)))
    render(lesson())
    const user = await openChat()
    await user.type(screen.getByLabelText('Your question'), 'Help{Enter}')
    await user.keyboard('{Escape}')
    finish(reply({ say: 'Try the loop.', remaining: 2 }))
    await waitFor(() =>
      expect(document.querySelector('.sp-tutor-heard')?.textContent).toBe(
        'Tutor: Try the loop. 2 tutor messages left today',
      ),
    )
  })

  it('sends a question once when it is submitted twice before the page redraws', async () => {
    ask.mockReturnValue(new Promise(() => {}))
    render(lesson())
    const user = await openChat()
    await user.type(screen.getByLabelText('Your question'), 'Help')
    const form = screen.getByLabelText('Your question').closest('form')!
    act(() => {
      form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }))
      form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }))
    })
    expect(ask).toHaveBeenCalledTimes(1)
  })

  it('leaves Escape to a code editor or another dialog that has focus', async () => {
    render(
      <>
        {lesson()}
        <div className="cm-editor">
          <textarea aria-label="Code" />
        </div>
        <div role="dialog" aria-label="Hint">
          <button type="button">Got it</button>
        </div>
      </>,
    )
    const user = await openChat()
    for (const name of ['Code', 'Got it']) {
      const element = name === 'Code' ? screen.getByLabelText('Code') : screen.getByRole('button', { name })
      element.focus()
      await user.keyboard('{Escape}')
      expect(screen.getByRole('dialog', { name: 'Tutor chat' })).toBeTruthy()
    }
  })

  describe('in hint mode', () => {
    // A card with hints stored on the server (a lesson's interactive exercise, say).
    const hints = (extra: Partial<TutorTarget> = {}) => (
      <StepTutorProvider
        chat={{ pageId: 7, cardKey: 'card-1', costsPoints: true, mode: 'scripted', storedHints: true, ...extra }}
      >
        <StepFooter status="answering" explanation={null} primary={{ label: 'Check', enabled: true, run: check }} />
      </StepTutorProvider>
    )

    it('names the trigger and the close button for hints', async () => {
      render(hints())
      expect(screen.queryByRole('button', { name: 'Ask the tutor' })).toBeNull()
      await openChat()
      expect(screen.getByRole('button', { name: 'Close hints' })).toBeTruthy()
      expect(screen.queryByRole('button', { name: 'Close the tutor chat' })).toBeNull()
    })

    it('shows no "Thinking…" and no think gesture while a stored hint is on its way', async () => {
      ask.mockReturnValue(new Promise(() => {}))
      render(hints())
      const user = await openChat()
      await user.click(screen.getByRole('button', { name: 'Show a hint' }))
      expect(screen.queryByText('Thinking…')).toBeNull()
      expect(shown().expression).not.toBe('thinking')
    })

    it('closes the card after the last stored hint, once, and moves focus to Close', async () => {
      ask.mockResolvedValue(reply({ say: 'The last one.', mode: 'scripted', last: true }))
      const { rerender } = render(hints())
      const user = await openChat()
      await user.click(screen.getByRole('button', { name: 'Show a hint' }))
      const log = screen.getByRole('log')
      await waitFor(() => expect(log.textContent).toContain('Tutor: The last one.'))
      expect(log.textContent).toContain(`Tutor: ${HINTS_END}`)
      expect(screen.queryByRole('button', { name: HINT_BUTTON })).toBeNull()
      expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Close hints' }))
      // Back on the card later: still closed, and the line is not said again.
      rerender(hints({ cardKey: 'card-2' }))
      rerender(hints({ cardKey: 'card-1' }))
      expect(screen.queryByRole('button', { name: HINT_BUTTON })).toBeNull()
      expect(log.textContent?.split(HINTS_END)).toHaveLength(2)
      expect(ask).toHaveBeenCalledTimes(1)
    })

    it('shows the closing line once when the server answers with it, known by the reply, not its words', async () => {
      // The server's copy of the line, worded differently: still said once, in the client's words.
      ask.mockResolvedValue(reply({ say: 'No more hints here.', mode: 'scripted', last: true, closing: true }))
      render(hints())
      const user = await openChat()
      await user.click(screen.getByRole('button', { name: 'Show a hint' }))
      const log = screen.getByRole('log')
      await waitFor(() => expect(log.textContent).toContain(HINTS_END))
      expect(log.textContent?.split(HINTS_END)).toHaveLength(2)
      expect(log.textContent).not.toContain('No more hints here.')
      expect(screen.queryByRole('button', { name: HINT_BUTTON })).toBeNull()
    })

    it('keeps the empty state and the no-hints line out of the live log', async () => {
      const { rerender } = render(hints())
      await openChat()
      const panel = screen.getByRole('dialog', { name: 'Hints' })
      expect(panel.textContent).toContain('Stuck?')
      expect(screen.getByRole('log').textContent).not.toContain('Stuck?')
      rerender(hints({ cardKey: 'card-2', storedHints: false }))
      expect(panel.textContent).toContain(NO_HINTS)
      expect(screen.getByRole('log').textContent).not.toContain(NO_HINTS)
    })

    it('says how few messages are left only on a card whose hints cost one', async () => {
      ask.mockResolvedValue(reply({ say: 'Look at the loop.', mode: 'scripted', remaining: 2 }))
      const { rerender } = render(hints())
      const user = await openChat()
      await user.click(screen.getByRole('button', { name: 'Show a hint' }))
      expect(await screen.findByText('2 tutor messages left today')).toBeTruthy()
      rerender(hints({ cardKey: 'card-2', storedHints: false }))
      expect(screen.queryByText(/messages? left today/)).toBeNull()
    })

    it('tutor upgrade note links to /subscribe', async () => {
      render(hints({ upgrade: true }))
      await openChat()
      const link = screen.getByRole('link', { name: 'Subscribe' })
      expect(link.getAttribute('href')).toBe('/subscribe')
      expect(link.closest('.sp-chat-upgrade')).not.toBeNull()
    })

    it('says a card has no hints, offers no button, and keeps the upgrade note', async () => {
      render(hints({ storedHints: false, upgrade: true }))
      await openChat()
      const panel = screen.getByRole('dialog', { name: 'Hints' })
      expect(panel.textContent).toContain(NO_HINTS)
      expect(panel.textContent).not.toContain('Stuck?')
      expect(screen.queryByRole('button', { name: HINT_BUTTON })).toBeNull()
      expect(panel.textContent).toContain(UPGRADE_NOTE)
      // The panel's only control takes focus.
      expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Close hints' }))
    })

    it('says a card has no hints even below earlier cards in the log', async () => {
      ask.mockResolvedValue(reply({ say: 'Look at the loop.', mode: 'scripted' }))
      const { rerender } = render(hints())
      const user = await openChat()
      await user.click(screen.getByRole('button', { name: 'Show a hint' }))
      await screen.findByRole('button', { name: 'Next hint' })
      rerender(hints({ cardKey: 'card-2', storedHints: false }))
      expect(screen.getByRole('dialog', { name: 'Hints' }).textContent).toContain(NO_HINTS)
      expect(screen.queryByRole('button', { name: HINT_BUTTON })).toBeNull()
    })

    it('marks where each card starts with a quiet divider that is not read out', async () => {
      ask.mockResolvedValue(reply({ say: 'Look at the loop.', mode: 'scripted' }))
      const { rerender } = render(hints({ cardLabel: 'Card 1' }))
      const user = await openChat()
      const log = screen.getByRole('log')
      // Nothing to divide yet.
      expect(log.querySelector('.sp-chat-divider')).toBeNull()
      await user.click(screen.getByRole('button', { name: 'Show a hint' }))
      await screen.findByRole('button', { name: 'Next hint' })
      expect(log.querySelector('.sp-chat-divider')).toBeNull()
      rerender(hints({ cardKey: 'card-2', cardLabel: 'Finish the greeting' }))
      const dividers = log.querySelectorAll('.sp-chat-divider')
      expect(dividers).toHaveLength(1)
      expect(dividers[0]?.textContent).toBe('Finish the greeting')
      expect(dividers[0]?.closest('[aria-hidden="true"]')).not.toBeNull()
      // A card passed without a word gets no divider of its own.
      rerender(hints({ cardKey: 'card-3', cardLabel: 'Card 3' }))
      expect([...log.querySelectorAll('.sp-chat-divider')].map((d) => d.textContent)).toEqual(['Card 3'])
      await user.click(screen.getByRole('button', { name: 'Show a hint' }))
      await waitFor(() => expect(log.querySelectorAll('.sp-chat-tutor')).toHaveLength(2))
      // The divider stays above the new card's bubbles.
      const rows = [...log.children].map((row) => row.className)
      expect(rows.indexOf(rows.find((c) => c.includes('sp-chat-divider')) ?? '')).toBe(1)
    })

    it('is titled Hints and offers one button in place of the question box', async () => {
      ask.mockResolvedValue(reply({ say: 'Look at the loop.', mode: 'scripted' }))
      render(hints())
      await openChat()
      const panel = screen.getByRole('dialog', { name: 'Hints' })
      expect(screen.getByRole('heading', { name: 'Hints' })).toBeTruthy()
      expect(panel.textContent).toContain("Stuck? I'll show you this card's hints, one at a time.")
      expect(screen.queryByRole('textbox')).toBeNull()
      expect(screen.queryByRole('button', { name: 'Send' })).toBeNull()
      // Hints are free: no word about points, even on a card that would cost them.
      expect(panel.textContent).not.toMatch(/points|free\./)
      expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Show a hint' }))
    })

    it('asks for the next hint, shows it without a question bubble, then offers the next', async () => {
      ask.mockResolvedValue(reply({ say: 'Look at the loop.', mode: 'scripted' }))
      render(hints())
      const user = await openChat()
      await user.click(screen.getByRole('button', { name: 'Show a hint' }))
      expect(ask).toHaveBeenCalledWith(expect.objectContaining({ pageId: 7, cardKey: 'card-1' }), 'Next hint')
      const log = screen.getByRole('log')
      await waitFor(() => expect(log.textContent).toContain('Tutor: Look at the loop.'))
      expect(log.textContent).not.toContain('You:')
      const next = screen.getByRole('button', { name: 'Next hint' })
      expect(document.activeElement).toBe(next)
      await user.click(next)
      expect(ask).toHaveBeenCalledTimes(2)
    })

    it('does nothing extra on Mod+Enter', async () => {
      render(hints())
      const user = await openChat()
      await user.keyboard('{Control>}{Enter}{/Control}')
      expect(ask).not.toHaveBeenCalled()
      expect(check).not.toHaveBeenCalled()
    })

    it('keeps the hint button focusable while a hint is on its way', async () => {
      ask.mockReturnValue(new Promise(() => {}))
      render(hints())
      const user = await openChat()
      const button = screen.getByRole('button', { name: 'Show a hint' })
      await user.click(button)
      expect((button as HTMLButtonElement).disabled).toBe(false)
      expect(button.getAttribute('aria-disabled')).toBe('true')
      expect(document.activeElement).toBe(button)
      await user.click(button)
      expect(ask).toHaveBeenCalledTimes(1)
    })

    it('says why the AI is gone when its help ended', async () => {
      render(hints({ upgrade: true }))
      await openChat()
      const panel = screen.getByRole('dialog', { name: 'Hints' })
      expect(panel.textContent).toContain(UPGRADE_NOTE)
      const described = document.getElementById(panel.getAttribute('aria-describedby') ?? '')
      expect(described?.textContent).toBe(`${UPGRADE_NOTE} Subscribe`)
    })

    it('has no upgrade note on a free course', async () => {
      render(hints({ upgrade: false }))
      await openChat()
      const panel = screen.getByRole('dialog', { name: 'Hints' })
      expect(panel.textContent).not.toContain(UPGRADE_NOTE)
      expect(panel.getAttribute('aria-describedby')).toBeNull()
    })

    it('offers "Next hint" per card, as the server counts hints per card', async () => {
      ask.mockResolvedValue(reply({ say: 'Look at the loop.', mode: 'scripted' }))
      const { rerender } = render(hints({ cardKey: 'card-1' }))
      const user = await openChat()
      await user.click(screen.getByRole('button', { name: 'Show a hint' }))
      await screen.findByRole('button', { name: 'Next hint' })
      rerender(hints({ cardKey: 'card-2' }))
      expect(screen.getByRole('button', { name: 'Show a hint' })).toBeTruthy()
      rerender(hints({ cardKey: 'card-1' }))
      expect(screen.getByRole('button', { name: 'Next hint' })).toBeTruthy()
    })

    it('offers the next hint even when the server answered with the AI', async () => {
      // The page said hints, but the learner has since subscribed: the panel stays as it is.
      ask.mockResolvedValue(reply({ say: 'Here is why.', mode: 'ai' }))
      render(hints())
      const user = await openChat()
      await user.click(screen.getByRole('button', { name: 'Show a hint' }))
      expect(await screen.findByRole('button', { name: 'Next hint' })).toBeTruthy()
    })
  })

  describe('on a puzzle card in hint mode', () => {
    const card = (extra: Partial<TutorTarget> = {}) => (
      <StepTutorProvider chat={{ pageId: 7, cardKey: 'p1', mode: 'scripted', ...extra }}>
        <PuzzleCardWithFooter />
      </StepTutorProvider>
    )
    // The card's own Hint button sits in the bar; the panel's is inside the dialog.
    const panelButton = () =>
      screen.queryByRole('dialog', { name: 'Hints' })?.querySelector<HTMLButtonElement>('.sp-chat-hint') ?? null
    const cardButton = () => document.querySelector<HTMLButtonElement>('.sp-actions .pz-hint')

    it("walks the puzzle's own hints, with the card button's label, and asks the server nothing", async () => {
      render(card())
      const user = await openChat()
      expect(panelButton()?.textContent).toBe('Hint · 3 left')
      expect(document.activeElement).toBe(panelButton())
      await user.click(panelButton()!)
      const log = screen.getByRole('log')
      expect(log.textContent).toContain('Tutor: Line 1: a 4-character answer.')
      // One sequence: the card's button counted the panel's hint.
      expect(cardButton()?.textContent).toContain('Hint · 2 left')
      expect(panelButton()?.textContent).toBe('Hint · 2 left')
      await user.click(panelButton()!)
      expect(panelButton()?.textContent).toBe('Show answer')
      expect(ask).not.toHaveBeenCalled()
      // Local hints: no pending bubble and no thinking robot.
      expect(screen.queryByText('Thinking…')).toBeNull()
      expect(shown().expression).not.toBe('thinking')
    })

    it("keeps focus on the panel's button after a panel hint, and the card button still focuses the blank", async () => {
      render(card())
      const user = await openChat()
      await user.click(panelButton()!)
      expect(document.activeElement).toBe(panelButton())
      await user.click(panelButton()!)
      expect(document.activeElement).toBe(panelButton())
      // Out of hints, focus moves on to Close, as before.
      await user.click(panelButton()!)
      expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Close hints' }))
    })

    it("the card's own Hint button still takes focus to the ringed blank", async () => {
      render(card())
      const user = userEvent.setup()
      await user.click(cardButton()!)
      expect(document.activeElement).toBe(screen.getByRole('textbox', { name: 'Blank 1 of 1' }))
    })

    it('shows a hint taken with the card button or H, once, even while the panel was closed', async () => {
      render(card())
      const user = userEvent.setup()
      await user.click(cardButton()!)
      act(() => {
        fireEvent.keyDown(document.body, { key: 'h' })
      })
      await openChat()
      const tutorRows = screen.getByRole('log').querySelectorAll('.sp-chat-tutor')
      expect(tutorRows).toHaveLength(2)
      expect(tutorRows[0]?.textContent).toContain('Line 1: a 4-character answer.')
      expect(panelButton()?.textContent).toBe('Show answer')
      expect(ask).not.toHaveBeenCalled()
    })

    it('after the answer, closes the card once, drops its button and moves focus to Close', async () => {
      render(card())
      const user = await openChat()
      for (let i = 0; i < 3; i += 1) await user.click(panelButton()!)
      const log = screen.getByRole('log')
      expect(log.textContent).toContain('Every gap now holds the answer.')
      expect(log.textContent?.split(HINTS_END)).toHaveLength(2)
      expect(panelButton()).toBeNull()
      expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Close hints' }))
    })

    it('drops the hint button once the puzzle is solved, without the closing line', async () => {
      render(card())
      const user = await openChat()
      await user.type(screen.getByRole('textbox', { name: 'Blank 1 of 1' }), 'name')
      const checkButton = screen.getByRole('button', { name: /^Check/ })
      await user.click(checkButton)
      // Solved: neither hint button is left, and the card's own success state is the last word.
      expect(cardButton()).toBeNull()
      expect(panelButton()).toBeNull()
      const log = screen.getByRole('log')
      expect(log.textContent).not.toContain(HINTS_END)
      expect(log.textContent).not.toContain('Line 1')
      // The learner's own place is kept: focus stays on the button they pressed, never on <body>.
      expect(document.activeElement).toBe(checkButton)
    })

    it('after a hint, a solved puzzle still says no closing line, and focus on the gone button moves to Close', async () => {
      render(card())
      const user = await openChat()
      await user.click(panelButton()!)
      await user.type(screen.getByRole('textbox', { name: 'Blank 1 of 1' }), 'name')
      panelButton()!.focus()
      // Checked while the panel's hint button holds focus (a click event moves no focus).
      act(() => {
        fireEvent.click(screen.getByRole('button', { name: /^Check/ }))
      })
      expect(panelButton()).toBeNull()
      expect(screen.getByRole('log').textContent).not.toContain(HINTS_END)
      expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Close hints' }))
    })

    it('records each hint given from the panel once', async () => {
      vi.mocked(recordHint).mockClear()
      render(card())
      const user = await openChat()
      await user.click(panelButton()!)
      await user.click(panelButton()!)
      expect(vi.mocked(recordHint).mock.calls).toEqual([
        [{ pageId: 7, puzzleKey: 'p1' }, 1],
        [{ pageId: 7, puzzleKey: 'p1' }, 2],
      ])
    })

    it('copies each hint once under StrictMode', async () => {
      render(<StrictMode>{card()}</StrictMode>)
      const user = await openChat()
      await user.click(panelButton()!)
      await user.click(cardButton()!)
      const rows = screen.getByRole('log').querySelectorAll('.sp-chat-tutor')
      expect(rows).toHaveLength(2)
      await user.click(panelButton()!)
      expect(screen.getByRole('log').querySelectorAll('.sp-chat-tutor')).toHaveLength(4)
      expect(screen.getByRole('log').textContent?.split(HINTS_END)).toHaveLength(2)
    })

    it('still gives a local hint while the daily limit is used up and its error shows', async () => {
      ask.mockResolvedValue({ ok: false, error: "You have used all of today's tutor messages.", remaining: 0 })
      const { rerender } = render(card({ mode: 'ai' }))
      const user = await openChat()
      await user.type(screen.getByRole('textbox', { name: 'Your question' }), 'Help{Enter}')
      expect(await screen.findByRole('alert')).toBeTruthy()
      // The page now says hints (a later render after the trial ended).
      rerender(card())
      expect(screen.getByRole('alert')).toBeTruthy()
      await user.click(panelButton()!)
      expect(screen.getByRole('log').textContent).toContain('Line 1: a 4-character answer.')
      expect(ask).toHaveBeenCalledTimes(1)
      // Nothing here spends a message, so the count is not shown (M6).
      expect(screen.queryByText(/messages? left today/)).toBeNull()
    })

    it('speaks each hint once: the footer stays quiet while the hints panel is open', async () => {
      render(card())
      const verdict = () => document.querySelector('.sp-verdict')?.textContent ?? ''
      const user = userEvent.setup()
      // Closed panel: the footer says the hint, as before.
      await user.click(cardButton()!)
      expect(verdict()).toContain('Line 1: a 4-character answer.')
      await openChat()
      expect(verdict()).not.toContain('Line 1')
      await user.click(panelButton()!)
      const bubbles = screen.getByRole('log').querySelectorAll('.sp-chat-tutor')
      expect(bubbles).toHaveLength(2)
      const second = (bubbles[1]?.textContent ?? '').replace('Tutor: ', '')
      expect(second).not.toBe('')
      expect(verdict()).not.toContain(second)
    })

    it('turns to hints when the trial ends mid-session, without the server reply', async () => {
      ask.mockResolvedValue(reply({ say: HINTS_END, mode: 'scripted', last: true }))
      render(card({ mode: 'ai', courseIsFree: false }))
      const user = await openChat()
      await user.type(screen.getByRole('textbox', { name: 'Your question' }), 'Help{Enter}')
      const panel = await screen.findByRole('dialog', { name: 'Hints' })
      expect(panel.textContent).not.toContain(HINTS_END)
      expect(panel.textContent).not.toContain('You: Help')
      expect(panel.textContent).toContain(UPGRADE_NOTE)
      expect(document.activeElement).toBe(panelButton())
      expect(panelButton()?.textContent).toBe('Hint · 3 left')
    })
  })

  it('has no upgrade note and keeps its question box with the AI tutor', async () => {
    render(lesson())
    await openChat()
    const panel = screen.getByRole('dialog', { name: 'Tutor chat' })
    expect(screen.getByRole('heading', { name: 'Ask the tutor' })).toBeTruthy()
    expect(panel.textContent).not.toContain(UPGRADE_NOTE)
    expect(screen.getByRole('textbox', { name: 'Your question' })).toBeTruthy()
  })
})

describe('the tutor picker in the chat panel', () => {
  beforeEach(() => {
    ask.mockReset()
    ask.mockResolvedValue(reply())
    avatarProps.mockClear()
  })

  function PickingLesson({ onPick }: { onPick: (character: Character) => void }) {
    const [character, setCharacter] = useState<Character>('robot')
    return (
      <StepTutorProvider
        chat={{ pageId: 7, cardKey: 'card-1', costsPoints: false }}
        character={character}
        onCharacterChange={(next) => {
          onPick(next)
          setCharacter(next)
        }}
      >
        <StepFooter status="answering" explanation={null} primary={{ label: 'Check', enabled: true, run: check }} />
      </StepTutorProvider>
    )
  }

  it('is not offered when the page keeps no choice', async () => {
    render(lesson())
    await openChat()
    expect(screen.queryByRole('group', { name: 'Your tutor' })).toBeNull()
  })

  it('shows every tutor with the current one chosen, and swaps the robot on a pick', async () => {
    const onPick = vi.fn()
    render(<PickingLesson onPick={onPick} />)
    const user = await openChat()
    const group = screen.getByRole('group', { name: 'Your tutor' })
    const radios = within(group).getAllByRole('radio')
    expect(radios.map((radio) => radio.closest('label')?.textContent)).toEqual(['Robot', 'Floater', 'Orb', 'Shard', 'Joe'])
    expect((within(group).getByRole('radio', { name: 'Robot' }) as HTMLInputElement).checked).toBe(true)

    await user.click(within(group).getByRole('radio', { name: 'Orb' }))
    expect(onPick).toHaveBeenCalledWith('orb')
    expect((within(group).getByRole('radio', { name: 'Orb' }) as HTMLInputElement).checked).toBe(true)
    expect(shown()?.character).toBe('orb')
    // The panel stays open for the next question.
    expect(screen.getByRole('dialog', { name: 'Tutor chat' })).toBeTruthy()
  })
})

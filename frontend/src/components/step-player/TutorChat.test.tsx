import { act, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { askTutor, type TutorAnswer, type TutorTarget } from './askTutor'
import StepFooter from './StepFooter'
import { StepTutorProvider } from './StepTutor'
import { UPGRADE_NOTE } from './tutorMode'

// The real robot needs WebGL; this stand-in records what it was told to show.
const avatarProps = vi.fn()
vi.mock('../tutor', async (original) => ({
  ...(await original<typeof import('../tutor')>()),
  TutorAvatar: (props: { expression: string; gesture?: { name: string; id: number } }) => {
    avatarProps(props)
    return <div data-testid="robot" />
  },
}))
vi.mock('./askTutor', async (original) => ({
  ...(await original<typeof import('./askTutor')>()),
  askTutor: vi.fn(),
}))
const ask = vi.mocked(askTutor)

const reply = (fields: Partial<Extract<TutorAnswer, { ok: true }>> = {}): TutorAnswer => ({
  ok: true,
  say: 'Look at the `for` line.',
  expression: 'wink',
  gesture: 'point',
  remaining: 40,
  cardPoints: null,
  mode: 'ai',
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

async function openChat() {
  const user = userEvent.setup()
  await user.click(screen.getByRole('button', { name: 'Ask the tutor' }))
  return user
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
    expect(screen.getByText('Questions on this card are free.')).toBeTruthy()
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
    const hints = (extra: Partial<TutorTarget> = {}) => (
      <StepTutorProvider chat={{ pageId: 7, cardKey: 'card-1', costsPoints: true, mode: 'scripted', ...extra }}>
        <StepFooter status="answering" explanation={null} primary={{ label: 'Check', enabled: true, run: check }} />
      </StepTutorProvider>
    )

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
      expect(described?.textContent).toBe(UPGRADE_NOTE)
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

  it('has no upgrade note and keeps its question box with the AI tutor', async () => {
    render(lesson())
    await openChat()
    const panel = screen.getByRole('dialog', { name: 'Tutor chat' })
    expect(screen.getByRole('heading', { name: 'Ask the tutor' })).toBeTruthy()
    expect(panel.textContent).not.toContain(UPGRADE_NOTE)
    expect(screen.getByRole('textbox', { name: 'Your question' })).toBeTruthy()
  })
})

import { act, render as rtlRender, screen, waitFor, type RenderOptions } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { CHARACTER_SPECS } from '../tutor/characters'
import { askTutor, type TutorTarget } from './askTutor'
import StepFooter, { type StepStatus } from './StepFooter'
import { MOVE_SECONDS, StepTutorProvider } from './StepTutor'
import { UPGRADE_NOTE } from './tutorMode'

// The upgrade note holds a router Link, so every render sits in a router.
const render = (ui: React.ReactElement, options?: RenderOptions) =>
  rtlRender(ui, { wrapper: MemoryRouter, ...options })

// The real robot needs WebGL; this stand-in records what it was told to show.
const avatarProps = vi.fn()
vi.mock('../tutor', async (original) => ({
  ...(await original<typeof import('../tutor')>()),
  TutorAvatar: (props: { expression: string; paused?: boolean; gesture?: { name: string; id: number } }) => {
    avatarProps(props)
    return <div data-testid="robot" />
  },
}))

vi.mock('./askTutor', async (original) => ({
  ...(await original<typeof import('./askTutor')>()),
  askTutor: vi.fn(),
}))
const ask = vi.mocked(askTutor)

const primary = { label: 'Check', enabled: true, run: () => {} }
const footer = (status: StepStatus, key = 'a') => (
  <StepFooter key={key} status={status} explanation={null} primary={primary} />
)
const shown = () => avatarProps.mock.calls.at(-1)?.[0]

describe('the tutor robot in the lesson footer', () => {
  beforeEach(() => avatarProps.mockClear())

  it('stands in the footer and greets the learner', () => {
    const { container } = render(<StepTutorProvider>{footer('answering')}</StepTutorProvider>)
    expect(container.querySelector('.sp-footer [data-testid="robot"]')).not.toBeNull()
    expect(shown().expression).toBe('happy')
    expect(shown().gesture.name).toBe('wave')
  })

  it('shows the robot unless another character is asked for', () => {
    const { rerender } = render(<StepTutorProvider>{footer('answering')}</StepTutorProvider>)
    expect(shown().character).toBe('robot')
    rerender(<StepTutorProvider character="floater">{footer('answering')}</StepTutorProvider>)
    expect(shown().character).toBe('floater')
  })

  it('reacts to a right and a wrong answer, then rests', () => {
    const { rerender } = render(<StepTutorProvider>{footer('answering')}</StepTutorProvider>)
    rerender(<StepTutorProvider>{footer('incorrect')}</StepTutorProvider>)
    expect(shown().expression).toBe('thinking')
    rerender(<StepTutorProvider>{footer('correct')}</StepTutorProvider>)
    expect(shown().expression).toBe('success')
    expect(shown().gesture.name).toBe('happy_hop')
    rerender(<StepTutorProvider>{footer('answering')}</StepTutorProvider>)
    expect(shown().expression).toBe('neutral')
    expect(shown().gesture).toBeUndefined()
  })

  it('has Joe cheer a right answer', () => {
    const { rerender } = render(<StepTutorProvider character="joe">{footer('answering')}</StepTutorProvider>)
    rerender(<StepTutorProvider character="joe">{footer('correct')}</StepTutorProvider>)
    expect(shown().gesture.name).toBe('cheer')
  })

  it('keeps the same robot when the next card draws a new footer', () => {
    const { rerender } = render(<StepTutorProvider>{footer('correct', 'card-1')}</StepTutorProvider>)
    const robot = screen.getByTestId('robot')
    rerender(<StepTutorProvider>{footer('reading', 'card-2')}</StepTutorProvider>)
    expect(screen.getByTestId('robot')).toBe(robot)
    expect(robot.closest('.sp-footer')).not.toBeNull()
  })

  it('draws no robot in a footer outside a lesson player', () => {
    const { container } = render(footer('answering'))
    expect(container.querySelector('.sp-tutor-slot')).toBeNull()
  })

  it('is hidden from screen readers, since the verdict text says it all', () => {
    render(<StepTutorProvider>{footer('answering')}</StepTutorProvider>)
    expect(screen.getByTestId('robot').closest('[aria-hidden="true"]')).not.toBeNull()
  })

  describe('motion', () => {
    beforeEach(() => vi.useFakeTimers())
    afterEach(() => vi.useRealTimers())

    it('holds still a few seconds after each cue and moves again on the next', () => {
      const { rerender } = render(<StepTutorProvider>{footer('answering')}</StepTutorProvider>)
      expect(shown().paused).toBe(false)
      act(() => vi.advanceTimersByTime(MOVE_SECONDS * 1000))
      expect(shown().paused).toBe(true)
      rerender(<StepTutorProvider>{footer('correct')}</StepTutorProvider>)
      expect(shown().paused).toBe(false)
      act(() => vi.advanceTimersByTime(MOVE_SECONDS * 1000))
      expect(shown().paused).toBe(true)
    })

    it('asks a character that eases to rest early enough to be still on time', () => {
      const settle = CHARACTER_SPECS.floater.settleSeconds
      expect(settle).toBeGreaterThan(0)
      render(<StepTutorProvider character="floater">{footer('answering')}</StepTutorProvider>)
      act(() => vi.advanceTimersByTime((MOVE_SECONDS - settle) * 1000 - 1))
      expect(shown().paused).toBe(false)
      act(() => vi.advanceTimersByTime(1))
      expect(shown().paused).toBe(true)
    })

    it('leaves Alto time to finish a blink within the five seconds', () => {
      const face = CHARACTER_SPECS.robot.faceSettleSeconds ?? 0
      expect(face).toBeGreaterThan(0)
      render(<StepTutorProvider character="robot">{footer('answering')}</StepTutorProvider>)
      act(() => vi.advanceTimersByTime((MOVE_SECONDS - face) * 1000 - 1))
      expect(shown().paused).toBe(false)
      act(() => vi.advanceTimersByTime(1))
      expect(shown().paused).toBe(true)
    })
  })

  describe('tutor mode', () => {
    // A card whose hints the server holds, so hint mode has a button to offer.
    const lesson = (target: Partial<TutorTarget>) => (
      <StepTutorProvider chat={{ pageId: 7, cardKey: 'x-1', storedHints: true, ...target }}>
        {footer('answering')}
      </StepTutorProvider>
    )
    const cost = /A question takes 2 points/

    beforeEach(() => ask.mockReset())

    it('switches to hints, with the upgrade note, when the trial ends mid-lesson', async () => {
      ask.mockResolvedValue({
        ok: true, say: 'Try the loop.', expression: 'neutral', remaining: 5, cardPoints: null, mode: 'scripted', last: false, closing: false,
      })
      render(lesson({ costsPoints: true, mode: 'ai', courseIsFree: false }))
      const user = userEvent.setup()
      await user.click(screen.getByRole('button', { name: 'Ask the tutor' }))
      expect(screen.getByText(cost)).toBeTruthy()
      expect(screen.queryByText(UPGRADE_NOTE)).toBeNull()
      await user.type(screen.getByRole('textbox', { name: 'Your question' }), 'Help{Enter}')
      await waitFor(() => expect(screen.queryByRole('textbox')).toBeNull())
      const panel = screen.getByRole('dialog', { name: 'Hints' })
      expect(panel.textContent).toContain('Tutor: Try the loop.')
      expect(panel.textContent).toContain(UPGRADE_NOTE)
      expect(screen.queryByText(cost)).toBeNull()
      // The box that had focus is gone; focus goes to the hint button in its place.
      expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Next hint' }))
    })

    it('switches without the upgrade note on a free course', async () => {
      ask.mockResolvedValue({
        ok: true, say: 'Try the loop.', expression: 'neutral', remaining: 5, cardPoints: null, mode: 'scripted', last: false, closing: false,
      })
      render(lesson({ mode: 'ai', courseIsFree: true }))
      const user = userEvent.setup()
      await user.click(screen.getByRole('button', { name: 'Ask the tutor' }))
      await user.type(screen.getByRole('textbox', { name: 'Your question' }), 'Help{Enter}')
      await waitFor(() => expect(screen.getByRole('dialog', { name: 'Hints' })).toBeTruthy())
      expect(screen.queryByText(UPGRADE_NOTE)).toBeNull()
    })

    it('says nothing about points in hint mode, even on a card that would cost them', async () => {
      render(lesson({ costsPoints: true, mode: 'scripted' }))
      await userEvent.setup().click(screen.getByRole('button', { name: 'Hints' }))
      expect(screen.queryByText(cost)).toBeNull()
      expect(screen.queryByText(/points|free\./)).toBeNull()
    })
  })
})

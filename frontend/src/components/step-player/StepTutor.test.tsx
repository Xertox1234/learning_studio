import { act, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import StepFooter, { type StepStatus } from './StepFooter'
import { MOVE_SECONDS, StepTutorProvider } from './StepTutor'

// The real robot needs WebGL; this stand-in records what it was told to show.
const avatarProps = vi.fn()
vi.mock('../tutor', async (original) => ({
  ...(await original<typeof import('../tutor')>()),
  TutorAvatar: (props: { expression: string; paused?: boolean; gesture?: { name: string; id: number } }) => {
    avatarProps(props)
    return <div data-testid="robot" />
  },
}))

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
  })
})

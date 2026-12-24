import { act, render, screen } from '@testing-library/react'
import type { ComponentType } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import ExerciseTimerJs from './ExerciseTimer'

const ExerciseTimer = ExerciseTimerJs as unknown as ComponentType<{ startTime: number }>

describe('ExerciseTimer', () => {
  beforeEach(() => vi.useFakeTimers())
  afterEach(() => vi.useRealTimers())

  it('counts the seconds and names the time for a screen reader', () => {
    render(<ExerciseTimer startTime={Date.now()} />)
    act(() => vi.advanceTimersByTime(65_000))
    const timer = screen.getByRole('timer', { name: 'Time elapsed: 01:05' })
    expect(timer.textContent).toBe('01:05')
  })

  it('is not a live region, which would announce every second', () => {
    render(<ExerciseTimer startTime={Date.now()} />)
    // role="timer" is aria-live="off" by itself; nothing may turn it on.
    const timer = screen.getByRole('timer')
    expect(timer.closest('[aria-live]')).toBeNull()
  })
})

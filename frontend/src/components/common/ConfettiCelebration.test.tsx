import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import type { ComponentType } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import ConfettiCelebrationJs from './ConfettiCelebration'

const bursts = vi.hoisted(() => ({ count: 0 }))
vi.mock('react-confetti-explosion', async () => {
  const { useEffect } = await import('react')
  function Burst() {
    useEffect(() => {
      bursts.count += 1
    }, [])
    return null
  }
  return { default: Burst }
})

// An untyped JavaScript component: state the props these tests pass.
const ConfettiCelebration = ConfettiCelebrationJs as unknown as ComponentType<{
  isVisible?: boolean
  onComplete?: () => void
  title?: string
  message?: string
  type?: string
  autoHide?: boolean
  autoHideDelay?: number
}>

const popup = (onComplete: () => void, extra = {}) => (
  <ConfettiCelebration isVisible type="exercise" title="Well done" onComplete={onComplete} autoHideDelay={4000} {...extra} />
)
const pass = (ms: number) => act(() => vi.advanceTimersByTime(ms))

beforeEach(() => {
  bursts.count = 0
  vi.useFakeTimers()
})
afterEach(() => {
  cleanup()
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

describe('ConfettiCelebration that closes by itself', () => {
  it('bursts once and closes once after its delay, however often the page is redrawn', () => {
    const onComplete = vi.fn()
    const { rerender } = render(popup(() => onComplete()))
    for (let second = 0; second < 3; second += 1) {
      pass(1000)
      rerender(popup(() => onComplete()))
    }
    expect(screen.getByText('Well done')).toBeTruthy()
    expect(onComplete).not.toHaveBeenCalled()
    pass(1000)
    expect(onComplete).toHaveBeenCalledTimes(1)
    pass(10_000)
    expect(onComplete).toHaveBeenCalledTimes(1)
    expect(bursts.count).toBe(1)
    expect(screen.queryByText('Well done')).toBeNull()
  })

  it('never reports back once it has gone', () => {
    const onComplete = vi.fn()
    const { unmount } = render(popup(onComplete))
    pass(3999)
    unmount()
    pass(10_000)
    expect(onComplete).not.toHaveBeenCalled()
    expect(vi.getTimerCount()).toBe(0)
  })

  it('is said by a live region that was there before it, and takes no focus', () => {
    const { container, rerender } = render(popup(() => {}, { isVisible: false }))
    const region = container.querySelector('[aria-live="polite"]')!
    expect(region.textContent).toBe('')
    rerender(popup(() => {}))
    expect(container.querySelector('[aria-live="polite"]')).toBe(region)
    expect(region.textContent).toContain('Well done')
    expect(document.activeElement).toBe(document.body)
    expect(screen.queryByRole('button')).toBeNull()
  })

  it.each([
    ['Escape', () => fireEvent.keyDown(document, { key: 'Escape' })],
    ['a click beside it', () => fireEvent.click(document.querySelector('.bg-footer')!)],
  ])('can be closed early with %s, and still closes once', (_, close) => {
    const onComplete = vi.fn()
    render(popup(onComplete))
    close()
    expect(screen.queryByText('Well done')).toBeNull()
    pass(10_000)
    expect(onComplete).toHaveBeenCalledTimes(1)
  })

  it('keeps its Escape and its click from the page behind', () => {
    render(popup(() => {}))
    const handled: boolean[] = []
    const chat = (event: KeyboardEvent) => handled.push(event.defaultPrevented)
    document.addEventListener('keydown', chat)
    // False: cancelled, so the press moves no focus.
    expect(fireEvent.mouseDown(document.querySelector('.bg-footer')!)).toBe(false)
    fireEvent.keyDown(document.body, { key: 'Escape' })
    fireEvent.keyDown(document.body, { key: 'Escape' })
    document.removeEventListener('keydown', chat)
    expect(handled).toEqual([true, false])
  })

  it('shows the pop-up without the burst when less motion is asked for', () => {
    vi.stubGlobal('matchMedia', (query: string) => ({ matches: query.includes('prefers-reduced-motion') }))
    render(popup(() => {}))
    expect(screen.getByText('Well done')).toBeTruthy()
    expect(bursts.count).toBe(0)
  })
})

describe('ConfettiCelebration for a finished course', () => {
  it('stays until Continue Learning', () => {
    const onComplete = vi.fn()
    render(<ConfettiCelebration isVisible autoHide={false} title="Course Complete!" onComplete={onComplete} />)
    pass(60_000)
    expect(screen.getByRole('heading', { name: 'Course Complete!' })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'View Certificate' })).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Continue Learning' }))
    pass(300)
    expect(onComplete).toHaveBeenCalledTimes(1)
  })
})

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createClock } from './clock'

beforeEach(() => vi.useFakeTimers())
afterEach(() => vi.useRealTimers())

/** What a wait ended as, once it has. */
const watch = (wait: Promise<boolean>): { hurried?: boolean } => {
  const seen: { hurried?: boolean } = {}
  void wait.then((hurried) => (seen.hurried = hurried))
  return seen
}

describe('the clock of a session', () => {
  it('waits', async () => {
    const seen = watch(createClock().wait(100))
    await vi.advanceTimersByTimeAsync(99)
    expect(seen).toEqual({})
    await vi.advanceTimersByTimeAsync(1)
    expect(seen).toEqual({ hurried: false })
  })

  it('stops while paused, and keeps what was left', async () => {
    const clock = createClock()
    const seen = watch(clock.wait(100))
    await vi.advanceTimersByTimeAsync(60)
    clock.pause()
    await vi.advanceTimersByTimeAsync(5000)
    clock.resume()
    await vi.advanceTimersByTimeAsync(39)
    expect(seen).toEqual({})
    await vi.advanceTimersByTimeAsync(1)
    expect(seen).toEqual({ hurried: false })
  })

  it('starts a wait asked for while paused only afterwards', async () => {
    const clock = createClock()
    clock.pause()
    const seen = watch(clock.wait(10))
    await vi.advanceTimersByTimeAsync(1000)
    expect(seen).toEqual({})
    clock.resume()
    await vi.advanceTimersByTimeAsync(10)
    expect(seen).toEqual({ hurried: false })
  })

  it('ends what is waiting when it is hurried, and not what comes after', async () => {
    const clock = createClock()
    const first = watch(clock.wait(1000))
    const second = watch(clock.wait(9000))
    clock.hurry()
    const later = watch(clock.wait(1000))
    await vi.advanceTimersByTimeAsync(0)
    expect([first, second, later]).toEqual([{ hurried: true }, { hurried: true }, {}])
  })

  it('is not hurried while paused', async () => {
    const clock = createClock()
    const seen = watch(clock.wait(1000))
    clock.pause()
    clock.hurry()
    clock.resume()
    await vi.advanceTimersByTimeAsync(999)
    expect(seen).toEqual({})
  })

  it('tells who asked when it stops and goes on, once each', () => {
    const clock = createClock()
    const told = vi.fn()
    const leave = clock.watch(told)
    clock.pause()
    clock.pause()
    expect(clock.paused).toBe(true)
    clock.resume()
    clock.resume()
    expect(told.mock.calls).toEqual([[true], [false]])
    leave()
    clock.pause()
    expect(told).toHaveBeenCalledTimes(2)
  })
})

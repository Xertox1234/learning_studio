import { describe, expect, it, vi } from 'vitest'
import { BLINK_SECONDS, blinkDelay, createFaceScreen, squash, SWAP_SECONDS } from './faceScreen'

const LAYOUT = { uvAspect: 1.5, eyeU: 0.2, eyeV: 0.5, eyeRadiusV: 0.15 }

function stubContext() {
  const fillRect = vi.fn()
  const ctx = new Proxy({ fillRect } as Record<string | symbol, unknown>, {
    get: (target, name) => target[name] ?? (() => {}),
    set: () => true,
  }) as unknown as CanvasRenderingContext2D
  return { ctx, fillRect }
}

const screenWith = (random = () => 1) => {
  const { ctx } = stubContext()
  return createFaceScreen(ctx, 300, 200, LAYOUT, random)
}

describe('squash', () => {
  it('is shut at the middle and open at both ends', () => {
    expect(squash(0, 0.2)).toBe(1)
    expect(squash(0.1, 0.2)).toBeCloseTo(0)
    expect(squash(0.2, 0.2)).toBe(1)
    expect(squash(5, 0.2)).toBe(1)
  })
})

describe('blink delay', () => {
  it('is between 2.5 and 6 seconds', () => {
    expect(blinkDelay(0)).toBe(2.5)
    expect(blinkDelay(1)).toBe(6)
    expect(blinkDelay(9)).toBe(6)
  })
})

describe('face screen', () => {
  it('paints once, then rests until something changes', () => {
    const screen = screenWith()
    expect(screen.update(0.016, 0)).toBe(true)
    expect(screen.update(0.016, 0)).toBe(false)
  })

  it('swaps to a new expression at the middle of a squash', () => {
    const screen = screenWith()
    screen.update(0.016, 0)
    screen.setExpression('happy')
    expect(screen.update(SWAP_SECONDS * 0.25, 0)).toBe(true)
    expect(screen.showing).toBe('neutral')
    screen.update(SWAP_SECONDS * 0.5, 0)
    expect(screen.showing).toBe('happy')
    screen.update(SWAP_SECONDS, 0)
    expect(screen.update(0.016, 0)).toBe(false)
  })

  it('ends on the last expression asked for during a swap', () => {
    const screen = screenWith()
    screen.setExpression('happy')
    screen.update(SWAP_SECONDS * 0.6, 0)
    screen.setExpression('love')
    for (let i = 0; i < 20; i += 1) screen.update(SWAP_SECONDS / 4, 0)
    expect(screen.showing).toBe('love')
  })

  it('repaints an animated face on every frame', () => {
    const screen = screenWith()
    screen.setExpression('loading')
    for (let i = 0; i < 10; i += 1) screen.update(SWAP_SECONDS / 4, 0)
    expect(screen.showing).toBe('loading')
    expect(screen.update(0.016, 0)).toBe(true)
    expect(screen.update(0.016, 0)).toBe(true)
  })

  it('blinks eye faces after the delay, and then rests again', () => {
    const screen = screenWith(() => 0) // blink after 2.5 s
    screen.update(0.016, 0)
    expect(screen.update(2.4, 0)).toBe(false)
    expect(screen.update(0.1, 0)).toBe(true)
    screen.update(BLINK_SECONDS, 0)
    expect(screen.update(0.016, 0)).toBe(false)
  })

  it('does not blink an icon', () => {
    const screen = screenWith(() => 0)
    screen.setExpression('alert')
    for (let i = 0; i < 10; i += 1) screen.update(SWAP_SECONDS / 4, 0)
    expect(screen.update(10, 0)).toBe(false)
  })

  it('repaints while the eyes turn to a new point, then rests', () => {
    const screen = screenWith()
    screen.update(0.016, 0)
    expect(screen.gazing).toBe(false)
    screen.setGaze(1, -0.5)
    expect(screen.gazing).toBe(true)
    expect(screen.update(0.016, 0)).toBe(true)
    for (let i = 0; i < 200 && screen.gazing; i += 1) screen.update(0.016, 0)
    expect(screen.gazing).toBe(false)
    expect(screen.update(0.016, 0)).toBe(false)
  })

  it('keeps the gaze inside its range and ignores a point that is not a number', () => {
    const screen = screenWith()
    screen.update(0.016, 0)
    screen.setGaze(Number.NaN, 0)
    expect(screen.gazing).toBe(false)
    screen.setGaze(40, 0)
    screen.update(10, 0)
    screen.setGaze(1, 0) // 40 was held to 1, so this is where the eyes already are
    expect(screen.gazing).toBe(false)
  })

  it('does not blink straight after coming back from an icon', () => {
    const screen = screenWith(() => 0)
    screen.update(0.016, 0)
    screen.setExpression('heart')
    screen.update(SWAP_SECONDS, 0)
    screen.update(10, 0) // far past the blink that was due
    screen.setExpression('neutral')
    screen.update(SWAP_SECONDS, 0)
    expect(screen.showing).toBe('neutral')
    expect(screen.update(0.016, 0)).toBe(false)
  })
})

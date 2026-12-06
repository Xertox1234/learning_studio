import { describe, expect, it } from 'vitest'
import {
  BLINK_SECONDS,
  blinkDelay,
  blinkOpenness,
  chooseMode,
  clipAfter,
  GESTURES,
  isGesture,
  loops,
} from './avatarMachine'

describe('avatar clips', () => {
  it('loops only the resting clip', () => {
    expect(loops('idle')).toBe(true)
    for (const gesture of GESTURES) expect(loops(gesture)).toBe(false)
  })

  it('returns to idle after any gesture', () => {
    for (const gesture of GESTURES) expect(clipAfter(gesture)).toBe('idle')
    expect(clipAfter('idle')).toBe('idle')
  })

  it('does not count idle as a gesture', () => {
    expect(isGesture('wave')).toBe(true)
    expect(isGesture('idle')).toBe(false)
    expect(isGesture(3)).toBe(false)
  })
})

describe('avatar mode', () => {
  it('goes live only with WebGL and without reduced motion', () => {
    expect(chooseMode({ reducedMotion: false, webgl: true })).toBe('live')
    expect(chooseMode({ reducedMotion: true, webgl: true })).toBe('portrait')
    expect(chooseMode({ reducedMotion: false, webgl: false })).toBe('portrait')
    expect(chooseMode({ reducedMotion: true, webgl: false })).toBe('portrait')
  })
})

describe('blinking', () => {
  it('waits between 2.5 and 6 seconds', () => {
    expect(blinkDelay(0)).toBe(2.5)
    expect(blinkDelay(1)).toBe(6)
    expect(blinkDelay(7)).toBe(6)
  })

  it('shuts the eyes at the middle of a blink and opens them at both ends', () => {
    expect(blinkOpenness(0)).toBe(1)
    expect(blinkOpenness(BLINK_SECONDS / 2)).toBeCloseTo(0)
    expect(blinkOpenness(BLINK_SECONDS)).toBe(1)
    expect(blinkOpenness(BLINK_SECONDS * 3)).toBe(1)
  })
})

import { describe, expect, it } from 'vitest'
import {
  chooseMode,
  clipAfter,
  GESTURES,
  isGesture,
  loops,
  gazeToward,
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

describe('gaze toward a point', () => {
  const box = { left: 100, top: 100, width: 200, height: 400 }

  it('looks straight ahead at its own head', () => {
    expect(gazeToward(box, 200, 204)).toEqual([0, 0])
  })

  it('looks right and down for a point to the right and below, and stops at the edge', () => {
    const [x, y] = gazeToward(box, 440, 444)
    expect(x).toBeCloseTo(0.5)
    expect(y).toBeCloseTo(0.5)
    expect(gazeToward(box, 5000, -5000)).toEqual([1, -1])
  })

  it('looks ahead when the robot has no size yet', () => {
    expect(gazeToward({ left: 0, top: 0, width: 0, height: 0 }, 50, 50)).toEqual([0, 0])
  })
})

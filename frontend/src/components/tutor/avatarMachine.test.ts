import { describe, expect, it } from 'vitest'
import {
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

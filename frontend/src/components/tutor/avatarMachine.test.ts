import { describe, expect, it } from 'vitest'
import { chooseMode, gazeReach, isGesture, gazeToward } from './avatarMachine'

describe('avatar clips', () => {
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

  it('turns by degrees across the page when the robot is drawn small', () => {
    // A footer robot 105px tall in a 1280 x 800 window: a full turn is 40% of the diagonal away.
    const reach = gazeReach(105, 1280, 800)
    expect(reach).toBeCloseTo(603.8, 1)
    const small = { left: 100, top: 700, width: 84, height: 105 }
    const [x, y] = gazeToward(small, 142 + reach / 2, 727.3 - reach / 4, reach)
    expect(x).toBeCloseTo(0.5)
    expect(y).toBeCloseTo(-0.25)
    // A robot that fills the window keeps its own measure.
    expect(gazeReach(900, 1280, 800)).toBe(1080)
  })

  it('looks ahead when the robot has no size yet', () => {
    expect(gazeToward({ left: 0, top: 0, width: 0, height: 0 }, 50, 50)).toEqual([0, 0])
  })
})

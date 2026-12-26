import { describe, expect, it } from 'vitest'
import { LIT_SECONDS, litMark, mouthAt } from './lessonVoice'

describe('litMark', () => {
  // "a bb cc", a character each half second.
  const line = {
    marks: [
      { target: 'code' as const, start: 2, end: 4 },
      { target: 'page' as const, start: 5, end: 7 },
    ],
    starts: [0, 0.5, 1, 1.5, 2, 2.5, 3],
    duration: 3.5,
  }

  it('lights a part from its words on, for long enough to be found', () => {
    expect(litMark(line, 0.9)).toBeNull()
    expect(litMark(line, 1)).toBe(0)
    expect(litMark(line, 1 + LIT_SECONDS - 0.01)).toBe(0)
    expect(litMark(line, 1 + LIT_SECONDS + 0.01)).toBeNull()
  })

  it('hands over to the next part when its words come', () => {
    const quick = { ...line, starts: [0, 0.1, 0.2, 0.3, 0.4, 0.5, 0.6], duration: 2 }
    expect(litMark(quick, 0.49)).toBe(0)
    expect(litMark(quick, 0.5)).toBe(1)
  })
})

describe('mouthAt', () => {
  it('moves smoothly between the shapes and stops at the last', () => {
    const mouth = [0, 0, 100, 50]
    const [open, round] = mouthAt(mouth, 0.5 / 30 - 0.05)
    expect(open).toBeCloseTo(0.5)
    expect(round).toBeCloseTo(0.25)
    expect(mouthAt(mouth, 9)).toEqual([1, 0.5])
    expect(mouthAt([], 1)).toEqual([0, 0])
  })
})

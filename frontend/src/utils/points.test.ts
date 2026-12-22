import { describe, expect, it } from 'vitest'
import { pointsText } from './points'

describe('pointsText', () => {
  it('gives only the points earned in a free course', () => {
    expect(pointsText({ earned: 90, possible: 90 }, true)).toBe('90 points')
    expect(pointsText({ earned: 1, possible: 10 }, true)).toBe('1 point')
  })

  it('sets the points against what was possible in a course with the AI tutor', () => {
    expect(pointsText({ earned: 84, possible: 90 }, false)).toBe('84 of 90 points')
  })
})

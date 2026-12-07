import { describe, expect, it } from 'vitest'
import { EXPRESSIONS, FACE_COLORS, FACES, isExpression, type Pen } from './faces'

/** A pen that accepts every drawing call and counts the shapes it was asked for. */
function countingPen() {
  const counts = { fill: 0, stroke: 0 }
  const pen = new Proxy(
    {},
    {
      get: (_target, name) => {
        if (name === 'fill' || name === 'stroke') return () => (counts[name] += 1)
        return () => {}
      },
      set: () => true,
    },
  ) as Pen
  return { pen, counts }
}

describe('faces', () => {
  it('draws something for every expression, at any moment', () => {
    for (const name of EXPRESSIONS) {
      const face = FACES[name]
      for (const time of [0, 0.37, 12.5]) {
        const { pen, counts } = countingPen()
        if (face.kind === 'eyes') {
          face.eye(pen, -1, time)
          face.eye(pen, 1, time)
        } else {
          face.draw(pen, time, 0.5)
        }
        expect(counts.fill + counts.stroke, name).toBeGreaterThan(0)
      }
    }
  })

  it('uses a known colour for every face', () => {
    for (const name of EXPRESSIONS) expect(FACE_COLORS[FACES[name].color]).toMatch(/^#[0-9a-f]{6}$/)
  })

  it('has both eye faces and icons', () => {
    const kinds = new Set(EXPRESSIONS.map((name) => FACES[name].kind))
    expect([...kinds].sort()).toEqual(['eyes', 'icon'])
  })

  it('recognises expression names and nothing else', () => {
    expect(isExpression('happy')).toBe(true)
    expect(isExpression('loading')).toBe(true)
    expect(isExpression('toString')).toBe(false)
    expect(isExpression(undefined)).toBe(false)
  })
})

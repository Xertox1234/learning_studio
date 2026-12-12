import { describe, expect, it, vi } from 'vitest'
import { EXPRESSIONS } from './faces'
import { createFloaterFace, FLOATER_FACES, HEART } from './floaterFace'

const LAYOUT = { uvAspect: 1.25, screenColor: 'navy', faceColor: 'white' }
const WIDTH = 152
const HEIGHT = 121

function faceWith(lit: (cell: number) => number = () => 0) {
  const fillRect = vi.fn()
  const rasterise = vi.fn((_text: string, wide: number, high: number) =>
    Uint8Array.from({ length: wide * high }, (_, cell) => lit(cell)),
  )
  const face = createFloaterFace({ fillStyle: '', fillRect }, WIDTH, HEIGHT, LAYOUT, rasterise)
  return { face, fillRect, rasterise }
}

describe("Floater's face", () => {
  it('has a face for every expression', () => {
    for (const expression of EXPRESSIONS) expect(FLOATER_FACES[expression]).toBeTruthy()
  })

  it('rests on the heart, which needs no text', () => {
    const { face, fillRect, rasterise } = faceWith()
    expect(FLOATER_FACES.neutral).toBe(HEART)
    expect(face.update(0.016, 0)).toBe(true)
    expect(rasterise).not.toHaveBeenCalled()
    // The screen, then one square per mark of the heart.
    expect(fillRect).toHaveBeenNthCalledWith(1, 0, 0, WIDTH, HEIGHT)
    expect(fillRect.mock.calls.length).toBe(1 + 59)
  })

  it('paints once, then rests until the expression changes', () => {
    const { face } = faceWith()
    expect(face.update(0.016, 0)).toBe(true)
    expect(face.update(0.016, 1)).toBe(false)
    face.setExpression('neutral')
    expect(face.update(0.016, 0)).toBe(false)
    face.setExpression('happy')
    expect(face.showing).toBe('happy')
    expect(face.update(0.016, 0)).toBe(true)
  })

  it('lights the cells an emoticon covers, and works each emoticon out only once', () => {
    const { face, fillRect, rasterise } = faceWith((cell) => (cell === WIDTH + 2 ? 1 : 0))
    face.setExpression('happy')
    face.update(0.016, 0)
    expect(rasterise).toHaveBeenCalledWith(':)', WIDTH, HEIGHT)
    expect(fillRect).toHaveBeenLastCalledWith(2, 1, 1, 1)
    face.setExpression('sad')
    face.update(0.016, 0)
    face.setExpression('happy')
    face.update(0.016, 0)
    expect(rasterise).toHaveBeenCalledTimes(2)
  })

  it('does not follow a gaze', () => {
    const { face } = faceWith()
    face.update(0.016, 0)
    face.setGaze(1, 1)
    expect(face.gazing).toBe(false)
    expect(face.update(0.016, 0)).toBe(false)
  })
})

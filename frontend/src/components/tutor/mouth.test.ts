import { Group, Object3D } from 'three'
import { describe, expect, it } from 'vitest'
import { babble, createMouth } from './mouth'

function modelWithMouth() {
  const model = new Group()
  const head = new Object3D()
  const jaw = new Object3D()
  const left = new Object3D()
  const right = new Object3D()
  head.name = 'head'
  jaw.name = 'jaw'
  left.name = 'mouthL'
  right.name = 'mouthR'
  left.position.set(0.05, 0, 0)
  right.position.set(-0.05, 0, 0)
  head.add(jaw, left, right)
  model.add(head)
  return { model, jaw, left, right }
}

describe('createMouth', () => {
  it('gives a model without a jaw no mouth', () => {
    expect(createMouth(new Group())).toBeUndefined()
  })

  it('drops the jaw to open, and shuts it again', () => {
    const { model, jaw } = modelWithMouth()
    const mouth = createMouth(model)!
    expect(mouth.open).toBe(false)
    mouth.update(1, 1, 0)
    expect(mouth.open).toBe(true)
    expect(jaw.rotation.x).toBeCloseTo((24 * Math.PI) / 180, 2)
    mouth.update(1, 0, 0)
    expect(mouth.open).toBe(false)
    expect(jaw.rotation.x).toBeCloseTo(0, 5)
  })

  it('brings both corners in and forward for a round mouth', () => {
    const { model, left, right } = modelWithMouth()
    createMouth(model)!.update(1, 0, 1)
    // In proportion, so a wide mouth like Joe's rounds as much as Alto's.
    expect(left.position.x).toBeCloseTo(0.05 * (1 - 0.268), 4)
    expect(right.position.x).toBeCloseTo(-0.05 * (1 - 0.268), 4)
    expect(left.position.z).toBeCloseTo(0.05 * 0.12, 4)
  })
})

describe('babble', () => {
  it('stays between shut and open, and is shut in silence', () => {
    for (let time = 0; time < 5; time += 0.01) {
      expect(babble(0, time)).toBeCloseTo(0)
      expect(babble(1, time)).toBeGreaterThanOrEqual(0)
      expect(babble(1, time)).toBeLessThanOrEqual(1)
    }
  })
})

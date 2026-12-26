import { Group, Object3D, PerspectiveCamera, Quaternion, Vector3 } from 'three'
import { describe, expect, it } from 'vitest'
import { EXPRESSIONS } from './faces'
import { BODY_MOST, createLivingFace, eyeEdge, HEAD_MOST, lidsAt, limitHead, MOODS, placeEye } from './livingFace'

const LAYOUT = { uvAspect: 1.6, eyeU: 0.27, eyeV: 0.6, eyeRadiusV: 0.2 }
const WIDE = 512
const TALL = 320
const STEP = 1 / 60

/** A canvas that keeps the size of each eye it was asked to draw. */
function recordingCanvas() {
  const eyes: { wide: number; tall: number }[] = []
  const ctx = new Proxy(
    {},
    {
      get: (_target, name) =>
        name === 'roundRect'
          ? (_x: number, _y: number, wide: number, tall: number) => void eyes.push({ wide, tall })
          : () => {},
      set: () => true,
    },
  ) as CanvasRenderingContext2D
  return { ctx, eyes }
}

function setUp(random: () => number = () => 0.5) {
  const model = new Group()
  const neck = new Object3D()
  const head = new Object3D()
  head.name = 'head'
  head.position.y = 0.75
  // Bones rarely line up with the world; neither does this one.
  head.rotation.set(0.4, 0.3, -0.2)
  const spine = new Object3D()
  spine.name = 'spine'
  neck.add(head)
  spine.add(neck)
  model.add(spine)
  const rest = head.getWorldQuaternion(new Quaternion())
  const camera = new PerspectiveCamera(26, 1, 0.05, 20)
  camera.position.set(0.15, 0.84, 1.5)
  const { ctx, eyes } = recordingCanvas()
  const face = createLivingFace(ctx, WIDE, TALL, LAYOUT, model, random)
  /** Runs for some seconds with the body turned by `yaw`. */
  const run = (seconds: number, yaw = 0): void => {
    for (let t = 0; t < seconds; t += STEP) {
      face.release()
      neck.rotation.y = yaw
      face.aim(STEP, camera)
      face.update(STEP, 0)
    }
  }
  /** How far the head is turned from facing the learner, in radians. */
  const headFrom = (): number => {
    model.updateMatrixWorld(true)
    const turned = head.getWorldQuaternion(new Quaternion()).multiply(rest.clone().invert())
    const facing = new Vector3(0, 0, 1).applyQuaternion(turned)
    const toLearner = camera.position.clone().sub(head.getWorldPosition(new Vector3()))
    return Math.atan2(facing.x, facing.z) - Math.atan2(toLearner.x, toLearner.z)
  }
  return { face, head, spine, eyes, run, headFrom }
}

describe('where the eyes go', () => {
  it('keeps both eyes on the part of the screen that shows, from any side', () => {
    for (let seenFrom = -HEAD_MOST.yaw; seenFrom <= HEAD_MOST.yaw; seenFrom += 0.02) {
      for (let middle = -0.5; middle <= 0.5; middle += 0.02) {
        for (const side of [-1, 1] as const) {
          const eye = placeEye(side, middle * WIDE, 0.18 * WIDE, seenFrom, WIDE)
          expect(eye.middle * side + eye.wide / 2).toBeLessThanOrEqual(eyeEdge(side, seenFrom) * WIDE + 1e-6)
          expect(eye.wide).toBeGreaterThan(0.12 * WIDE)
        }
      }
    }
  })

  it('leaves an eye that is well inside as it was', () => {
    expect(placeEye(1, 100, 60, 0, WIDE)).toEqual({ middle: 100, wide: 60 })
  })
})

describe('the head', () => {
  it('never turns past its limit', () => {
    for (let angle = -3; angle <= 3; angle += 0.1) expect(Math.abs(limitHead(angle))).toBeLessThanOrEqual(HEAD_MOST.yaw)
  })

  it('stays with the learner while a gesture turns the body', () => {
    for (const yaw of [-1.2, -0.5, 0.5, 1.2]) {
      const { run, headFrom } = setUp()
      run(2, yaw)
      expect(Math.abs(headFrom())).toBeLessThan(HEAD_MOST.yaw + 0.03)
    }
  })

  it('turns part of the way to what it is told to look at, and not for the eyes alone', () => {
    const { face, run, headFrom } = setUp()
    face.setGaze(1, 0)
    run(3)
    expect(Math.abs(headFrom())).toBeLessThan(0.06)
    face.setGaze(1, 0, true)
    run(3)
    expect(headFrom()).toBeGreaterThan(0.15)
    expect(headFrom()).toBeLessThanOrEqual(HEAD_MOST.yaw)
    face.setGaze(0, 0)
    run(3)
    expect(Math.abs(headFrom())).toBeLessThan(0.06)
  })

  it('takes the upper body along, a little, and puts it back for the clip', () => {
    const { face, spine, run } = setUp()
    const before = spine.quaternion.clone()
    run(1)
    expect(spine.quaternion.angleTo(before)).toBeLessThan(1e-6)
    face.setGaze(1, 0, true)
    run(5)
    expect(spine.quaternion.angleTo(before)).toBeGreaterThan(BODY_MOST * 0.9)
    expect(spine.quaternion.angleTo(before)).toBeLessThanOrEqual(BODY_MOST + 1e-6)
    face.release()
    expect(spine.quaternion.angleTo(before)).toBeLessThan(1e-6)
  })

  it('goes back to how the clip left it before the clip moves it again', () => {
    const { face, head, run } = setUp()
    const before = head.quaternion.clone()
    run(1, 0.6)
    expect(head.quaternion.angleTo(before)).toBeGreaterThan(0.05)
    face.release()
    expect(head.quaternion.angleTo(before)).toBeLessThan(1e-6)
  })
})

describe('blinking', () => {
  it('shuts the lids and opens them again', () => {
    expect([lidsAt(-1), lidsAt(0), lidsAt(0.08), lidsAt(0.26), lidsAt(9)]).toEqual([1, 1, 0, 1, 1])
  })
})

describe('holding still', () => {
  // A lesson stops the tutor five seconds after each cue, whatever he is doing.
  it('ends with open eyes on the learner, soon, whenever it is asked', () => {
    let seed = 7
    const random = (): number => (seed = (seed * 16807) % 2147483647) / 2147483647
    const { face, eyes, run } = setUp(random)
    for (let stop = 0; stop < 60; stop++) {
      run(0.4 + random() * 2)
      face.setStill(true)
      run(0.3)
      expect(face.gazing).toBe(false)
      expect(eyes.at(-1)!.tall).toBeCloseTo(1.4, 1)
      face.setStill(false)
    }
  })

  it('does not move again until it is let go', () => {
    const { face, eyes, run } = setUp()
    run(1)
    face.setStill(true)
    run(0.8)
    const drawn = eyes.length
    run(12) // long enough for a blink and a glance away
    expect(eyes.length).toBe(drawn)
  })

  it('still follows the pointer', () => {
    const { face, run } = setUp()
    run(1)
    face.setStill(true)
    run(1)
    expect(face.gazing).toBe(false)
    face.setGaze(1, 0)
    expect(face.gazing).toBe(true)
    run(1)
    expect(face.gazing).toBe(false)
  })
})

describe('expressions', () => {
  it('has eyes for every face the tutor service can answer with', () => {
    // EMOTIONS in apps/api/services/tutor.py, and the right-answer face.
    for (const name of ['neutral', 'happy', 'joy', 'wink', 'thinking', 'surprised', 'worried', 'question', 'success'] as const) {
      expect(MOODS[name]).toBeDefined()
    }
  })

  it('shows every expression, and comes back to round eyes', () => {
    for (const name of EXPRESSIONS) {
      const { face, eyes, run } = setUp()
      run(0.5)
      face.setExpression(name)
      run(0.5)
      expect(face.showing).toBe(name)
      face.setExpression('neutral')
      run(1)
      expect(face.showing).toBe('neutral')
      expect(eyes.at(-1)!.tall).toBeCloseTo(1.4, 1)
    }
  })

  it('shuts one eye for a wink', () => {
    const { face, eyes, run } = setUp()
    face.setExpression('wink')
    run(1)
    const [left, right] = eyes.slice(-2)
    expect(left.tall).toBeGreaterThan(1)
    expect(right.tall).toBeLessThan(0.35)
  })
})

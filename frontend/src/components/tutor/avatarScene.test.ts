import { AnimationClip, Group, NumberKeyframeTrack, Object3D } from 'three'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

// The scene without a graphics card: everything of three.js is real but the renderer,
// the room's light and the model file.

let loop: (() => void) | null = null
const body = new Object3D()
let now = 0

vi.mock('three', async (original) => {
  const three = await original<typeof import('three')>()
  return {
    ...three,
    WebGLRenderer: class {
      setPixelRatio() {}
      setSize() {}
      render() {}
      dispose() {}
      forceContextLoss() {}
      setAnimationLoop(next: (() => void) | null) {
        loop = next
      }
    },
    PMREMGenerator: class {
      fromScene = () => ({ texture: null, dispose() {} })
      dispose() {}
    },
  }
})
vi.mock('three/addons/environments/RoomEnvironment.js', () => ({ RoomEnvironment: class { dispose() {} } }))
vi.mock('./tutorBloom', () => ({ createTutorBloom: () => { throw new Error('no glow here') } }))
vi.mock('three/addons/loaders/GLTFLoader.js', () => ({
  GLTFLoader: class {
    loadAsync = async () => {
      body.name = 'body'
      body.position.set(0, 0, 0)
      const scene = new Group().add(body)
      // Resting, the body rises from 1 to 2; waving, it is far to the right.
      const animations = [
        new AnimationClip('idle', 4, [new NumberKeyframeTrack('body.position[y]', [0, 4], [1, 2])]),
        new AnimationClip('wave', 1, [new NumberKeyframeTrack('body.position[x]', [0, 1], [10, 10])]),
      ]
      return { scene, animations }
    }
  },
}))

const { createAvatarScene } = await import('./avatarScene')

/** Lets this much time pass, in frames of 50 ms. */
const pass = (seconds: number): void => {
  for (let ms = 0; ms < seconds * 1000; ms += 50) {
    now += 50
    loop?.()
  }
}

describe('a tutor whose body holds still', () => {
  beforeEach(() => {
    now = 1000
    vi.spyOn(performance, 'now').mockImplementation(() => now)
    vi.stubGlobal('ResizeObserver', class { observe() {} disconnect() {} })
    vi.stubGlobal('requestAnimationFrame', () => 1)
    vi.stubGlobal('cancelAnimationFrame', () => {})
    const pen = new Proxy({}, { get: () => () => ({ addColorStop() {} }), set: () => true })
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(pen as never)
  })
  afterEach(() => {
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
  })

  const orb = () => createAvatarScene(document.createElement('canvas'), 'full', 'orb')

  it('moves until it is asked to hold still', async () => {
    await orb()
    pass(1)
    const before = body.position.y
    pass(1)
    expect(body.position.y).toBeGreaterThan(before)
  })

  it('stops where it stands, and goes on talking', async () => {
    const scene = await orb()
    const mouth = vi.fn(() => [1, 0] as const)
    scene.setMouth(mouth)
    pass(1)
    scene.setBodyStill(true)
    const before = body.position.y
    mouth.mockClear()
    pass(1)
    expect(body.position.y).toBeCloseTo(before)
    expect(mouth).toHaveBeenCalledTimes(20)
  })

  it('plays no gesture', async () => {
    const scene = await orb()
    scene.setBodyStill(true)
    scene.playGesture('wave')
    pass(1)
    expect(body.position.x).toBe(0)
  })

  it('eases out of a gesture into its resting pose', async () => {
    const scene = await orb()
    scene.playGesture('wave')
    pass(0.5)
    expect(body.position.x).toBeGreaterThan(9)
    scene.setBodyStill(true)
    pass(0.1)
    expect(body.position.x).toBeGreaterThan(1) // on its way, not there at a jump
    pass(1)
    expect(body.position.x).toBeCloseTo(0)
    expect(body.position.y).toBeCloseTo(1) // the resting clip's first moment
  })

  it('moves again when it may', async () => {
    const scene = await orb()
    scene.setBodyStill(true)
    pass(1)
    scene.setBodyStill(false)
    const before = body.position.y
    pass(1)
    expect(body.position.y).toBeGreaterThan(before)
    scene.playGesture('wave')
    pass(0.5)
    expect(body.position.x).toBeGreaterThan(9)
  })

  it('draws nothing while paused, and is still holding still afterwards', async () => {
    const scene = await orb()
    const mouth = vi.fn(() => [1, 0] as const)
    scene.setMouth(mouth)
    scene.setBodyStill(true)
    pass(1)
    scene.setPaused(true)
    expect(loop).toBeNull()
    scene.setPaused(false)
    mouth.mockClear()
    const before = body.position.y
    pass(1)
    expect(mouth).toHaveBeenCalled()
    expect(body.position.y).toBeCloseTo(before)
  })

  it('holds still when it is let go while still easing to rest', async () => {
    // Joe eases to rest when he is paused. A session loads him paused, and may need him at once.
    const scene = await createAvatarScene(document.createElement('canvas'), 'full', 'joe')
    scene.setPaused(true)
    scene.setBodyStill(true)
    pass(0.1)
    scene.setPaused(false)
    pass(0.5)
    const before = body.position.y
    pass(1)
    expect(body.position.y).toBeCloseTo(before)
  })
})

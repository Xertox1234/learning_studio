import {
  ACESFilmicToneMapping,
  AnimationAction,
  AnimationMixer,
  CanvasTexture,
  DirectionalLight,
  LoopOnce,
  LoopRepeat,
  Mesh,
  MeshPhysicalMaterial,
  PerspectiveCamera,
  PMREMGenerator,
  Scene,
  SRGBColorSpace,
  Timer,
  WebGLRenderer,
} from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js'
import modelUrl from '@/assets/tutor/robot.glb?url'
import layout from '@/assets/tutor/robot.layout.json'
import {
  type Clip,
  clipAfter,
  CROSSFADE_SECONDS,
  type Gesture,
  loops,
  REST_CLIP,
  type Framing,
} from './avatarMachine'
import type { Expression } from './faces'
import { createFaceScreen } from './faceScreen'

export interface AvatarScene {
  setExpression(expression: Expression): void
  playGesture(gesture: Gesture): void
  /** 0 to 1: how strongly the visor pulses, for "speaking". */
  setSpeaking(level: number): void
  setPaused(paused: boolean): void
  /** Turns the eyes: -1 to 1 each way, right and down positive (as the viewer sees it). */
  setGaze(x: number, y: number): void
  dispose(): void
}

const MAX_PIXEL_RATIO = 1.5
/** Where the camera stands and what it looks at, in metres. */
const CAMERA_VIEWS: Record<Framing, { from: [number, number, number]; at: [number, number, number] }> = {
  full: { from: [0.3, 0.5, 2.55], at: [0, 0.43, 0] },
  // Close enough that the face reads when the robot is drawn thumb-sized.
  bust: { from: [0.15, 0.52, 1.5], at: [0, 0.47, 0] },
}

const FACE_PIXELS_WIDE = 512
/** Emission above 1 keeps the face bright after tone mapping. */
const FACE_GLOW = 1.7

/**
 * Loads the robot onto `canvas` and starts it idling. The canvas is
 * transparent, so the page's own background shows behind the robot.
 */
export async function createAvatarScene(
  canvas: HTMLCanvasElement,
  framing: Framing = 'full',
): Promise<AvatarScene> {
  const renderer = new WebGLRenderer({ canvas, antialias: true, alpha: true })
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, MAX_PIXEL_RATIO))
  renderer.toneMapping = ACESFilmicToneMapping

  const scene = new Scene()
  // A glossy black robot shows only what it reflects, so it needs a room to
  // reflect and two cool lights from behind to keep its outline on dark pages.
  const pmrem = new PMREMGenerator(renderer)
  const room = new RoomEnvironment()
  const environment = pmrem.fromScene(room, 0.04)
  room.dispose()
  pmrem.dispose()
  scene.environment = environment.texture
  scene.environmentIntensity = 0.7
  for (const x of [-1.6, 1.6]) {
    const rim = new DirectionalLight(0xbfdcff, 2.4)
    rim.position.set(x, 1.4, -2)
    scene.add(rim)
  }

  const camera = new PerspectiveCamera(26, 1, 0.05, 20)
  const view = CAMERA_VIEWS[framing]
  camera.position.set(...view.from)
  camera.lookAt(...view.at)

  let gltf
  try {
    gltf = await new GLTFLoader().loadAsync(modelUrl)
  } catch (error) {
    environment.dispose()
    renderer.dispose()
    throw error
  }
  scene.add(gltf.scene)

  // The face is a 2D drawing, used as the glowing picture on the screen mesh.
  const faceCanvas = document.createElement('canvas')
  faceCanvas.width = FACE_PIXELS_WIDE
  faceCanvas.height = Math.round(FACE_PIXELS_WIDE / layout.uvAspect)
  const faceContext = faceCanvas.getContext('2d')
  if (!faceContext) {
    environment.dispose()
    renderer.dispose()
    throw new Error('2D canvas is not available')
  }
  const face = createFaceScreen(faceContext, faceCanvas.width, faceCanvas.height, layout)
  const faceTexture = new CanvasTexture(faceCanvas)
  const faceMaterials: MeshPhysicalMaterial[] = []
  faceTexture.flipY = false // glTF counts v from the top, as the canvas does
  faceTexture.colorSpace = SRGBColorSpace
  gltf.scene.traverse((object) => {
    if (object instanceof Mesh && object.material instanceof MeshPhysicalMaterial) {
      const material = object.material
      if (material.name !== 'FaceScreen') return
      material.emissiveMap = faceTexture
      material.emissive.setRGB(1, 1, 1)
      material.emissiveIntensity = FACE_GLOW
      // Bright room reflections on the glass read as a second pair of eyes.
      material.envMapIntensity = 0.3
      material.needsUpdate = true
      faceMaterials.push(material)
    }
  })

  const mixer = new AnimationMixer(gltf.scene)
  const actions = new Map<string, AnimationAction>()
  for (const clip of gltf.animations) {
    const action = mixer.clipAction(clip)
    const repeat = loops(clip.name as Clip)
    action.setLoop(repeat ? LoopRepeat : LoopOnce, repeat ? Infinity : 1)
    action.clampWhenFinished = !repeat
    actions.set(clip.name, action)
  }
  let current: AnimationAction | undefined

  const play = (name: Clip): void => {
    const next = actions.get(name)
    if (!next) return
    if (next === current) {
      // Restarting the clip that is playing: fading it in from nothing would
      // drop the robot to its rest pose for a moment.
      next.reset().play()
      return
    }
    current?.fadeOut(CROSSFADE_SECONDS)
    next.reset().fadeIn(CROSSFADE_SECONDS).play()
    current = next
  }
  const onFinished = (event: { action: AnimationAction }): void => {
    if (event.action === current) play(clipAfter(event.action.getClip().name as Clip))
  }
  mixer.addEventListener('finished', onFinished)
  play(REST_CLIP)

  const resize = (): void => {
    const width = canvas.clientWidth
    const height = canvas.clientHeight
    if (width === 0 || height === 0) return
    renderer.setSize(width, height, false)
    camera.aspect = width / height
    camera.updateProjectionMatrix()
    // Resizing wipes the picture, and a paused robot has no next frame to restore it.
    renderer.render(scene, camera)
  }
  const observer = new ResizeObserver(resize)
  observer.observe(canvas)
  resize()

  const timer = new Timer()
  let speaking = 0
  let time = 0

  const frame = (): void => {
    timer.update()
    const delta = Math.min(timer.getDelta(), 0.1)
    time += delta
    mixer.update(delta)

    const pulse = 0.5 + 0.5 * Math.sin(time * 14)
    if (face.update(delta, speaking)) faceTexture.needsUpdate = true
    for (const material of faceMaterials) material.emissiveIntensity = FACE_GLOW * (1 + 0.25 * speaking * pulse)

    renderer.render(scene, camera)
  }
  // Draw once now: a robot that starts paused or in a background tab must not be blank.
  frame()
  renderer.setAnimationLoop(frame)

  let paused = false
  let gazeFrame = 0
  // A paused robot has no frames, so its eyes get their own: the face only,
  // with the body held as it stands, until the eyes have arrived.
  const gazeStep = (): void => {
    gazeFrame = 0
    if (!paused || !face.gazing) return
    timer.update()
    if (face.update(Math.min(timer.getDelta(), 0.1), speaking)) {
      faceTexture.needsUpdate = true
      renderer.render(scene, camera)
    }
    if (face.gazing) gazeFrame = requestAnimationFrame(gazeStep)
  }

  return {
    setExpression(expression) {
      face.setExpression(expression)
    },
    playGesture(gesture) {
      play(gesture)
    },
    setSpeaking(level) {
      speaking = Math.min(1, Math.max(0, level))
    },
    setPaused(value) {
      paused = value
      if (paused) {
        renderer.setAnimationLoop(null)
        if (face.gazing && gazeFrame === 0) gazeFrame = requestAnimationFrame(gazeStep)
      } else {
        cancelAnimationFrame(gazeFrame)
        gazeFrame = 0
        timer.update() // drop the time spent paused
        renderer.setAnimationLoop(frame)
      }
    },
    setGaze(x, y) {
      face.setGaze(x, y)
      if (paused && face.gazing && gazeFrame === 0) {
        timer.update() // drop the time spent still
        gazeFrame = requestAnimationFrame(gazeStep)
      }
    },
    dispose() {
      cancelAnimationFrame(gazeFrame)
      renderer.setAnimationLoop(null)
      observer.disconnect()
      mixer.removeEventListener('finished', onFinished)
      mixer.stopAllAction()
      gltf.scene.traverse((object) => {
        if (object instanceof Mesh) {
          object.geometry.dispose()
          const materials = Array.isArray(object.material) ? object.material : [object.material]
          for (const material of materials) material.dispose()
        }
      })
      faceTexture.dispose()
      environment.dispose()
      renderer.dispose()
      // dispose() keeps the graphics context alive; browsers allow only a few.
      renderer.forceContextLoss()
    },
  }
}

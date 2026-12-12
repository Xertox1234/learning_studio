import {
  ACESFilmicToneMapping,
  AnimationAction,
  AnimationMixer,
  CanvasTexture,
  DirectionalLight,
  LinearFilter,
  LoopOnce,
  LoopRepeat,
  Mesh,
  MeshStandardMaterial,
  NearestFilter,
  NoToneMapping,
  PerspectiveCamera,
  PMREMGenerator,
  Scene,
  SRGBColorSpace,
  type Texture,
  TextureLoader,
  Timer,
  type ToneMapping,
  WebGLRenderer,
} from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js'
import floaterColourUrl from '@/assets/tutor/floater-basecolor.webp'
import floaterNormalUrl from '@/assets/tutor/floater-normal.webp'
import floaterRoughnessUrl from '@/assets/tutor/floater-roughness.webp'
import floaterModelUrl from '@/assets/tutor/floater.glb?url'
import floaterLayout from '@/assets/tutor/floater.layout.json'
import robotModelUrl from '@/assets/tutor/robot.glb?url'
import robotLayout from '@/assets/tutor/robot.layout.json'
import { CROSSFADE_SECONDS, type Framing } from './avatarMachine'
import { type AnyGesture, type Character, CHARACTER_SPECS, clipLoops } from './characters'
import type { Expression } from './faces'
import { createFaceScreen, type FaceScreen } from './faceScreen'
import { createFloaterFace, FLOATER_CELLS_WIDE } from './floaterFace'

export interface AvatarScene {
  setExpression(expression: Expression): void
  playGesture(gesture: AnyGesture): void
  /** 0 to 1: how strongly the visor pulses, for "speaking". */
  setSpeaking(level: number): void
  setPaused(paused: boolean): void
  /** Turns the eyes: -1 to 1 each way, right and down positive (as the viewer sees it). */
  setGaze(x: number, y: number): void
  dispose(): void
}

const MAX_PIXEL_RATIO = 2

/** What it takes to draw one character: its files, its lighting and its face. */
interface Kit {
  modelUrl: string
  /**
   * The model's surface, when its file does not carry it: its colours, how
   * rough each spot is (in the green channel) and its fine relief.
   */
  surface?: { colourUrl: string; roughnessUrl: string; normalUrl: string }
  toneMapping: ToneMapping
  environmentIntensity: number
  lights: readonly { color: number; intensity: number; at: [number, number, number] }[]
  /** The face canvas, in pixels. */
  faceWidth: number
  faceHeight: number
  /** True when each canvas pixel must stay a sharp square on the model. */
  facePixelArt: boolean
  /** Emission above 1 keeps the face bright. */
  faceGlow: number
  /** How strongly the screen reflects the room; left as the model has it when absent. */
  faceReflections?: number
  createFace(context: CanvasRenderingContext2D, width: number, height: number): FaceScreen
}

const ROBOT_FACE_PIXELS_WIDE = 512

const KITS: Record<Character, Kit> = {
  // A glossy black robot shows only what it reflects, so it needs a room to
  // reflect and two cool lights from behind to keep its outline on dark pages.
  robot: {
    modelUrl: robotModelUrl,
    toneMapping: ACESFilmicToneMapping,
    environmentIntensity: 0.7,
    lights: [
      { color: 0xbfdcff, intensity: 2.4, at: [-1.6, 1.4, -2] },
      { color: 0xbfdcff, intensity: 2.4, at: [1.6, 1.4, -2] },
    ],
    faceWidth: ROBOT_FACE_PIXELS_WIDE,
    faceHeight: Math.round(ROBOT_FACE_PIXELS_WIDE / robotLayout.uvAspect),
    facePixelArt: false,
    faceGlow: 1.7,
    // Bright room reflections on the glass read as a second pair of eyes.
    faceReflections: 0.3,
    createFace: (context, width, height) => createFaceScreen(context, width, height, robotLayout),
  },
  // Floater is old painted metal, rusted and matt: one plain light from the
  // front and nothing from behind, and no tone mapping, which would wash out
  // his colours. His rust, chips and rounded edges are in his surface pictures.
  floater: {
    modelUrl: floaterModelUrl,
    surface: { colourUrl: floaterColourUrl, roughnessUrl: floaterRoughnessUrl, normalUrl: floaterNormalUrl },
    toneMapping: NoToneMapping,
    environmentIntensity: 1,
    lights: [{ color: 0xffffff, intensity: 2.2, at: [1.5, 2.5, 3] }],
    faceWidth: FLOATER_CELLS_WIDE,
    faceHeight: Math.round(FLOATER_CELLS_WIDE / floaterLayout.uvAspect),
    facePixelArt: true,
    faceGlow: 1.8,
    createFace: (context, width, height) => createFloaterFace(context, width, height, floaterLayout),
  },
}

/** Pixel art on small patches: no smoothing and no mipmaps, or neighbours bleed into each other. */
function keepPixelsSharp(texture: Texture): void {
  texture.magFilter = NearestFilter
  texture.minFilter = LinearFilter
  texture.generateMipmaps = false
}

/**
 * Loads a character onto `canvas` and starts it idling. The canvas is
 * transparent, so the page's own background shows behind the robot.
 */
export async function createAvatarScene(
  canvas: HTMLCanvasElement,
  framing: Framing = 'full',
  character: Character = 'robot',
): Promise<AvatarScene> {
  const kit = KITS[character]
  const spec = CHARACTER_SPECS[character]
  const renderer = new WebGLRenderer({ canvas, antialias: true, alpha: true })
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, MAX_PIXEL_RATIO))
  renderer.toneMapping = kit.toneMapping

  const scene = new Scene()
  const pmrem = new PMREMGenerator(renderer)
  const room = new RoomEnvironment()
  const environment = pmrem.fromScene(room, 0.04)
  room.dispose()
  pmrem.dispose()
  scene.environment = environment.texture
  scene.environmentIntensity = kit.environmentIntensity
  for (const { color, intensity, at } of kit.lights) {
    const light = new DirectionalLight(color, intensity)
    light.position.set(...at)
    scene.add(light)
  }

  const camera = new PerspectiveCamera(26, 1, 0.05, 20)
  const view = spec.views[framing]
  camera.position.set(...view.from)
  camera.lookAt(...view.at)

  // The face is a 2D drawing, used as the glowing picture on the screen mesh.
  const faceCanvas = document.createElement('canvas')
  faceCanvas.width = kit.faceWidth
  faceCanvas.height = kit.faceHeight
  const faceContext = faceCanvas.getContext('2d')

  let gltf
  // The surface pictures, in the order colour, roughness, normal.
  const surface: Texture[] = []
  try {
    if (!faceContext) throw new Error('2D canvas is not available')
    const loader = new TextureLoader()
    const urls = kit.surface ? [kit.surface.colourUrl, kit.surface.roughnessUrl, kit.surface.normalUrl] : []
    // Every file is awaited before any can fail the scene, so a texture that
    // arrives after the model failed is still released below.
    const [model, ...textures] = await Promise.allSettled([
      new GLTFLoader().loadAsync(kit.modelUrl),
      ...urls.map((url) => loader.loadAsync(url)),
    ])
    for (const texture of textures) if (texture.status === 'fulfilled') surface.push(texture.value)
    if (model.status === 'rejected') throw model.reason
    for (const texture of textures) if (texture.status === 'rejected') throw texture.reason
    gltf = model.value
  } catch (error) {
    for (const texture of surface) texture.dispose()
    environment.dispose()
    renderer.dispose()
    throw error
  }
  scene.add(gltf.scene)

  const [colours, roughness, relief] = surface as (Texture | undefined)[]
  for (const texture of surface) {
    texture.flipY = false // glTF's v axis runs downwards
    // Drawn far smaller than it is painted, so it needs mipmaps or it shimmers.
    texture.anisotropy = renderer.capabilities.getMaxAnisotropy()
    texture.needsUpdate = true
  }
  if (colours) colours.colorSpace = SRGBColorSpace
  const face = kit.createFace(faceContext, faceCanvas.width, faceCanvas.height)
  const faceTexture = new CanvasTexture(faceCanvas)
  const faceMaterials: MeshStandardMaterial[] = []
  faceTexture.flipY = false // glTF counts v from the top, as the canvas does
  faceTexture.colorSpace = SRGBColorSpace
  if (kit.facePixelArt) keepPixelsSharp(faceTexture)
  const dressed = new Set<MeshStandardMaterial>()
  gltf.scene.traverse((object) => {
    if (!(object instanceof Mesh)) return
    const materials: unknown[] = Array.isArray(object.material) ? object.material : [object.material]
    for (const material of materials) {
      if (!(material instanceof MeshStandardMaterial) || dressed.has(material)) continue
      dressed.add(material)
      if (material.name === 'FaceScreen') {
        material.emissiveMap = faceTexture
        material.emissive.setRGB(1, 1, 1)
        material.emissiveIntensity = kit.faceGlow
        if (kit.faceReflections !== undefined) material.envMapIntensity = kit.faceReflections
        faceMaterials.push(material)
      } else if (colours) {
        material.map = colours
        if (roughness) {
          material.roughnessMap = roughness
          material.roughness = 1 // the picture says how rough; this only scales it
        }
        if (relief) material.normalMap = relief
      } else {
        continue
      }
      material.needsUpdate = true
    }
  })

  const mixer = new AnimationMixer(gltf.scene)
  const actions = new Map<string, AnimationAction>()
  for (const clip of gltf.animations) {
    const action = mixer.clipAction(clip)
    const repeat = clipLoops(spec, clip.name)
    action.setLoop(repeat ? LoopRepeat : LoopOnce, repeat ? Infinity : 1)
    action.clampWhenFinished = !repeat
    actions.set(clip.name, action)
  }
  let current: AnimationAction | undefined

  const play = (name: 'idle' | AnyGesture): void => {
    const next = actions.get(spec.clips[name])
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
    // Only gestures finish; the resting clip repeats for ever.
    if (event.action === current) play('idle')
  }
  mixer.addEventListener('finished', onFinished)
  play('idle')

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
  let paused = false
  let gazeFrame = 0
  // Settling: a character asked to hold still first eases to its resting pose.
  // The clip that was playing fades out, which leaves the model as it was built.
  let settleLeft = 0
  let settling: AnimationAction | undefined

  const frame = (): void => {
    timer.update()
    const delta = Math.min(timer.getDelta(), 0.1)
    time += delta
    mixer.update(delta)
    let settled = false
    if (settleLeft > 0) {
      settleLeft = Math.max(0, settleLeft - delta)
      settled = settleLeft === 0
    }
    if (settled) {
      settling = undefined
      current = undefined
      mixer.stopAllAction() // exactly at rest, whatever the fade left over
    }

    const pulse = 0.5 + 0.5 * Math.sin(time * 14)
    if (face.update(delta, speaking)) faceTexture.needsUpdate = true
    for (const material of faceMaterials) material.emissiveIntensity = kit.faceGlow * (1 + 0.25 * speaking * pulse)

    renderer.render(scene, camera)
    if (settled) holdStill()
  }

  // A paused robot has no frames, so its eyes get their own: the face only,
  // with the body held as it stands, until the eyes have arrived.
  const gazeStep = (): void => {
    gazeFrame = 0
    if (!paused || settleLeft > 0 || !face.gazing) return
    timer.update()
    if (face.update(Math.min(timer.getDelta(), 0.1), speaking)) {
      faceTexture.needsUpdate = true
      renderer.render(scene, camera)
    }
    if (face.gazing) gazeFrame = requestAnimationFrame(gazeStep)
  }
  const holdStill = (): void => {
    renderer.setAnimationLoop(null)
    if (face.gazing && gazeFrame === 0) gazeFrame = requestAnimationFrame(gazeStep)
  }

  // Draw once now: a robot that starts paused or in a background tab must not be blank.
  frame()
  renderer.setAnimationLoop(frame)

  return {
    setExpression(expression) {
      face.setExpression(expression)
    },
    playGesture(gesture) {
      if (settleLeft > 0) {
        // Asked for while easing to rest: it waits, as on any paused robot,
        // and plays when he moves again.
        settleLeft = 0
        settling = undefined
        holdStill()
      }
      play(gesture)
    },
    setSpeaking(level) {
      speaking = Math.min(1, Math.max(0, level))
    },
    setPaused(value) {
      if (value === paused) return
      paused = value
      if (paused) {
        if (spec.settleSeconds > 0 && current) {
          // Keep drawing while the clip fades out; frame() stops the loop at rest.
          settling = current.fadeOut(spec.settleSeconds)
          current = undefined
          settleLeft = spec.settleSeconds
        } else {
          holdStill()
        }
      } else {
        cancelAnimationFrame(gazeFrame)
        gazeFrame = 0
        settleLeft = 0
        if (!current) {
          // No gesture has taken over. Caught part-way down, the resting clip
          // carries on where it was. Otherwise it starts again: from rest, or
          // under a gesture that goes on fading out (it may already have ended).
          if (settling && settling === actions.get(spec.clips.idle)) {
            current = settling.stopFading().setEffectiveWeight(1)
          } else {
            play('idle')
          }
        }
        settling = undefined
        timer.update() // drop the time spent paused
        renderer.setAnimationLoop(frame)
      }
    },
    setGaze(x, y) {
      face.setGaze(x, y)
      if (paused && settleLeft === 0 && face.gazing && gazeFrame === 0) {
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
      for (const texture of surface) texture.dispose()
      environment.dispose()
      renderer.dispose()
      // dispose() keeps the graphics context alive; browsers allow only a few.
      renderer.forceContextLoss()
    },
  }
}

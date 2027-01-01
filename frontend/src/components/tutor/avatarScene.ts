import {
  ACESFilmicToneMapping,
  AnimationAction,
  AnimationMixer,
  CanvasTexture,
  DirectionalLight,
  LinearFilter,
  LoadingManager,
  LoopOnce,
  LoopRepeat,
  type Material,
  Mesh,
  MeshStandardMaterial,
  NearestFilter,
  NoToneMapping,
  type Object3D,
  PerspectiveCamera,
  PMREMGenerator,
  Scene,
  SRGBColorSpace,
  Texture,
  TextureLoader,
  Timer,
  type ToneMapping,
  Vector3,
  WebGLRenderer,
} from 'three'
import { type GLTF, GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js'
import floaterTextureUrl from '@/assets/tutor/floater-basecolor.webp'
import floaterModelUrl from '@/assets/tutor/floater.glb?url'
import floaterLayout from '@/assets/tutor/floater.layout.json'
import joeBaseColorUrl from '@/assets/tutor/joe-basecolor.webp'
import joeEmissiveUrl from '@/assets/tutor/joe-emissive.webp'
import joeModelUrl from '@/assets/tutor/joe.glb?url'
import joeLayout from '@/assets/tutor/joe.layout.json'
import orbBaseColorUrl from '@/assets/tutor/orb-basecolor.webp'
import orbEmissiveUrl from '@/assets/tutor/orb-emissive.webp'
import orbModelUrl from '@/assets/tutor/orb.glb?url'
import orbLayout from '@/assets/tutor/orb.layout.json'
import robotBaseColorUrl from '@/assets/tutor/robot-basecolor.webp'
import robotEmissiveUrl from '@/assets/tutor/robot-emissive.webp'
import robotModelUrl from '@/assets/tutor/robot.glb?url'
import robotLayout from '@/assets/tutor/robot.layout.json'
import shardBaseColorUrl from '@/assets/tutor/shard-basecolor.webp'
import shardEmissiveUrl from '@/assets/tutor/shard-emissive.webp'
import shardModelUrl from '@/assets/tutor/shard.glb?url'
import shardLayout from '@/assets/tutor/shard.layout.json'
import { CROSSFADE_SECONDS, type Framing, pullBack } from './avatarMachine'
import { type AnyGesture, type Character, CHARACTER_SPECS, clipLoops } from './characters'
import type { Expression } from './faces'
import { createFaceScreen, type FaceScreen } from './faceScreen'
import { createLivingFace, type LivingFace } from './livingFace'
import { babble, createMouth, type MouthShape } from './mouth'
import { createFloaterFace, FLOATER_CELLS_WIDE } from './floaterFace'
import type { BloomSettings, TutorBloom } from './tutorBloom'

export interface AvatarScene {
  setExpression(expression: Expression): void
  playGesture(gesture: AnyGesture): void
  /** 0 to 1: how strongly the visor pulses, for "speaking". */
  setSpeaking(level: number): void
  setPaused(paused: boolean): void
  /**
   * The body eases to its resting pose and holds it, and plays no gesture, while the
   * face goes on: it talks, blinks and looks about. For a learner who has asked for less motion.
   */
  setBodyStill(still: boolean): void
  /** Asked for the mouth's shape on every frame, open and round, 0 to 1 each; null when it has none to give. */
  setMouth(shape: MouthShape | undefined): void
  /**
   * Turns the eyes: -1 to 1 each way, right and down positive (as the viewer sees it).
   * With `head`, a head that can turn goes part of the way.
   */
  setGaze(x: number, y: number, head?: boolean): void
  /** The glow strength the character starts with; undefined when it draws no glow. */
  readonly glow: number | undefined
  /** Moves the camera to this view at once. */
  setFraming(framing: Framing): void
  /** Sets the glow strength (the test bench's slider). Does nothing without a glow. */
  setGlow(strength: number): void
  dispose(): void
}

const MAX_PIXEL_RATIO = 1.5

/** What it takes to draw one character: its files, its lighting and its face. */
interface Kit {
  modelUrl: string
  /**
   * The model's colours, when its file does not carry them. It is pixel art,
   * shown without smoothing.
   */
  textureUrl?: string
  /**
   * Where the pictures the model file names are served from, by the name the
   * file gives each. The build renames every asset, so the names alone would
   * not be found.
   */
  modelTextures?: Readonly<Record<string, string>>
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
  /**
   * Light that what the model emits spills past its outline. Absent: none,
   * and the character is drawn exactly as before there was any.
   */
  bloom?: BloomSettings
  /** `model` is the character as built. A face that also turns the head is a `LivingFace`. */
  createFace(context: CanvasRenderingContext2D, width: number, height: number, model: Object3D): FaceScreen | LivingFace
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
    // Strength picked from the review sheet (tripo-models run.py NAME review).
    // Alto's amber seams turn to an orange haze on a light page above this.
    bloom: { strength: 0.3, radius: 0.4, face: 0.5 },
    createFace: (context, width, height, model) => createLivingFace(context, width, height, robotLayout, model),
    modelTextures: {
      'robot-basecolor.webp': robotBaseColorUrl,
      'robot-emissive.webp': robotEmissiveUrl,
    },
  },
  // Floater is matt pixel art: plain light from the front, and no tone mapping,
  // which would wash out his painted colours.
  floater: {
    modelUrl: floaterModelUrl,
    textureUrl: floaterTextureUrl,
    toneMapping: NoToneMapping,
    environmentIntensity: 1,
    lights: [{ color: 0xffffff, intensity: 1.6, at: [1.5, 2.5, 3] }],
    faceWidth: FLOATER_CELLS_WIDE,
    faceHeight: Math.round(FLOATER_CELLS_WIDE / floaterLayout.uvAspect),
    facePixelArt: true,
    faceGlow: 1.8,
    createFace: (context, width, height) => createFloaterFace(context, width, height, floaterLayout),
  },
  // Orb is faceted charcoal with crimson seams and a matt visor, like Joe and
  // Shard: the robot's room, rim lights and face. His two textures are files
  // of their own for the same reason as Shard's.
  orb: {
    modelUrl: orbModelUrl,
    modelTextures: {
      'orb-basecolor.webp': orbBaseColorUrl,
      'orb-emissive.webp': orbEmissiveUrl,
    },
    toneMapping: ACESFilmicToneMapping,
    environmentIntensity: 0.7,
    lights: [
      { color: 0xbfdcff, intensity: 2.4, at: [-1.6, 1.4, -2] },
      { color: 0xbfdcff, intensity: 2.4, at: [1.6, 1.4, -2] },
    ],
    faceWidth: ROBOT_FACE_PIXELS_WIDE,
    faceHeight: Math.round(ROBOT_FACE_PIXELS_WIDE / orbLayout.uvAspect),
    facePixelArt: false,
    faceGlow: 1.7,
    faceReflections: 0.3,
    // Strength picked from the review sheet (tripo-models run.py NAME review).
    bloom: { strength: 0.4, radius: 0.4, face: 0.5 },
    createFace: (context, width, height) => createFaceScreen(context, width, height, orbLayout),
  },
  // Shard is faceted crystal with a matt visor and a glowing star above her
  // eyes, so she too takes the robot's room, rim lights and face. Her base
  // colour and glow are files of their own, because the loader reads a
  // picture stored inside a model through fetch() on a blob: address, and the
  // site's connect-src does not allow that.
  shard: {
    modelUrl: shardModelUrl,
    modelTextures: {
      'shard-basecolor.webp': shardBaseColorUrl,
      'shard-emissive.webp': shardEmissiveUrl,
    },
    toneMapping: ACESFilmicToneMapping,
    environmentIntensity: 0.7,
    lights: [
      { color: 0xbfdcff, intensity: 2.4, at: [-1.6, 1.4, -2] },
      { color: 0xbfdcff, intensity: 2.4, at: [1.6, 1.4, -2] },
    ],
    faceWidth: ROBOT_FACE_PIXELS_WIDE,
    faceHeight: Math.round(ROBOT_FACE_PIXELS_WIDE / shardLayout.uvAspect),
    facePixelArt: false,
    faceGlow: 1.7,
    faceReflections: 0.3,
    // Strength picked from the review sheet (tripo-models run.py NAME review).
    bloom: { strength: 0.4, radius: 0.4, face: 0.5 },
    createFace: (context, width, height) => createFaceScreen(context, width, height, shardLayout),
  },
  // Joe is dark faceted glass like Shard, with a matt screen across his eye
  // band: the robot's room, rim lights and face. His two textures are files
  // of their own for the same reason as hers.
  joe: {
    modelUrl: joeModelUrl,
    modelTextures: {
      'joe-basecolor.webp': joeBaseColorUrl,
      'joe-emissive.webp': joeEmissiveUrl,
    },
    toneMapping: ACESFilmicToneMapping,
    environmentIntensity: 0.7,
    lights: [
      { color: 0xbfdcff, intensity: 2.4, at: [-1.6, 1.4, -2] },
      { color: 0xbfdcff, intensity: 2.4, at: [1.6, 1.4, -2] },
    ],
    faceWidth: ROBOT_FACE_PIXELS_WIDE,
    faceHeight: Math.round(ROBOT_FACE_PIXELS_WIDE / joeLayout.uvAspect),
    facePixelArt: false,
    faceGlow: 1.7,
    faceReflections: 0.3,
    // Strength picked from the review sheet (tripo-models run.py NAME review).
    // Joe's white seams wash out his dark glass body above this.
    bloom: { strength: 0.2, radius: 0.4, face: 0.5 },
    createFace: (context, width, height) => createFaceScreen(context, width, height, joeLayout),
  },
}

/**
 * Loads a model file and the pictures it names. The file names them as they
 * were saved beside it; each request is sent to where the build put that
 * picture. GLTFLoader carries on without a picture it could not get, which
 * would show the character in plain grey, so a missing one fails the load here.
 */
async function loadModel(url: string, textures: Readonly<Record<string, string>> = {}): Promise<GLTF> {
  const manager = new LoadingManager()
  const missing: string[] = []
  manager.setURLModifier((requested) => textures[requested.slice(requested.lastIndexOf('/') + 1)] ?? requested)
  manager.onError = (failed) => missing.push(failed)
  const gltf = await new GLTFLoader(manager).loadAsync(url)
  if (missing.length > 0) {
    releaseModel(gltf)
    throw new Error(`The tutor model's pictures did not load: ${missing.join(', ')}`)
  }
  return gltf
}

/** Frees a loaded model: its shapes, its materials and the pictures on them. */
function releaseModel(gltf: GLTF): void {
  const released = new Set<Texture>()
  gltf.scene.traverse((object) => {
    if (!(object instanceof Mesh)) return
    object.geometry.dispose()
    const materials: Material[] = Array.isArray(object.material) ? object.material : [object.material]
    for (const material of materials) {
      for (const value of Object.values(material)) {
        if (!(value instanceof Texture) || released.has(value)) continue
        released.add(value)
        value.dispose()
        // The loader decodes pictures to bitmaps, which the browser keeps until they are closed.
        const image: unknown = value.image
        if (typeof ImageBitmap !== 'undefined' && image instanceof ImageBitmap) image.close()
      }
      material.dispose()
    }
  })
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
  let view = spec.views[framing]
  const cameraAt = new Vector3()
  const cameraTo = new Vector3()
  /** Places the camera between this framing's view (0) and the full view (1). */
  const aim = (wide: number): void => {
    camera.position.set(...view.from).lerp(cameraTo.set(...spec.views.full.from), wide)
    camera.lookAt(cameraAt.set(...view.at).lerp(cameraTo.set(...spec.views.full.at), wide))
  }
  aim(0)

  // The face is a 2D drawing, used as the glowing picture on the screen mesh.
  const faceCanvas = document.createElement('canvas')
  faceCanvas.width = kit.faceWidth
  faceCanvas.height = kit.faceHeight
  const faceContext = faceCanvas.getContext('2d')

  let gltf
  let colours: Texture | undefined
  let bloomModule: typeof import('./tutorBloom') | undefined
  try {
    if (!faceContext) throw new Error('2D canvas is not available')
    const loadingColours = kit.textureUrl ? new TextureLoader().loadAsync(kit.textureUrl) : undefined
    // Both files are awaited before either can fail the scene, so a texture
    // that arrives after the model failed is still released below.
    // No MeshoptDecoder: it compiles WebAssembly, which the site's script-src
    // does not allow, so every tutor model ships without meshopt compression.
    // The glow's code, only for a character that asks for a glow. It is
    // fetched beside the model, so the tutor does not wait for it afterwards.
    const loadingBloom = kit.bloom ? import('./tutorBloom') : undefined
    const [model, texture, bloomCode] = await Promise.allSettled([
      loadModel(kit.modelUrl, kit.modelTextures),
      loadingColours,
      loadingBloom,
    ])
    // Code that did not arrive only means no glow.
    if (bloomCode.status === 'fulfilled') bloomModule = bloomCode.value
    if (texture.status === 'fulfilled') colours = texture.value
    if (model.status === 'rejected') throw model.reason
    if (texture.status === 'rejected') throw texture.reason
    gltf = model.value
  } catch (error) {
    colours?.dispose()
    environment.dispose()
    renderer.dispose()
    throw error
  }
  scene.add(gltf.scene)

  if (colours) {
    colours.flipY = false // glTF's v axis runs downwards
    colours.colorSpace = SRGBColorSpace
    keepPixelsSharp(colours)
    colours.needsUpdate = true
  }
  const face = kit.createFace(faceContext, faceCanvas.width, faceCanvas.height, gltf.scene)
  const living = 'aim' in face ? face : undefined
  const mouth = createMouth(gltf.scene)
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
      } else {
        continue
      }
      material.needsUpdate = true
    }
  })

  // The glow, for a character that asks for one. A GPU that cannot do it, or
  // a glow that fails to start or fails on a frame, leaves the character
  // drawn plainly.
  let bloom: TutorBloom | undefined
  if (kit.bloom && bloomModule) {
    try {
      bloom = bloomModule.createTutorBloom(renderer, scene, camera, kit.bloom, faceMaterials)
    } catch {
      bloom = undefined
    }
  }
  const draw = (): void => {
    if (bloom) {
      try {
        bloom.render()
        return
      } catch {
        bloom.dispose()
        bloom = undefined
      }
    }
    renderer.render(scene, camera)
  }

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
  // Pulled back for by the bust view only: the full one shows them whole.
  const wideClips = new Set(spec.wideGestures?.map((gesture) => spec.clips[gesture]))
  let wide = 0
  let bodyStill = false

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
    // A clip held still goes on giving its pose, so the fade into it still runs.
    next.paused = bodyStill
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
    bloom?.setSize(width, height)
    // Resizing wipes the picture, and a paused robot has no next frame to restore it.
    draw()
  }
  const observer = new ResizeObserver(resize)
  observer.observe(canvas)
  resize()

  const timer = new Timer()
  let speaking = 0
  let mouthShape: MouthShape | undefined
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
    living?.release() // the head as the clip left it, for the clip to move on
    mixer.update(delta)
    const [open, round] = (paused ? [0, 0] : mouthShape?.()) ?? [babble(speaking, time), 0]
    mouth?.update(delta, open, round)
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

    const wanted = current && view !== spec.views.full && wideClips.has(current.getClip().name) ? pullBack(current.time, current.getClip().duration) : 0
    if (wanted !== wide) {
      // Limited, so a gesture cut short eases the camera home and never jumps it.
      const step = delta * 3
      wide += Math.min(step, Math.max(-step, wanted - wide))
      aim(wide)
    }

    const pulse = 0.5 + 0.5 * Math.sin(time * 14)
    living?.aim(delta, camera)
    if (face.update(delta, speaking)) faceTexture.needsUpdate = true
    for (const material of faceMaterials) material.emissiveIntensity = kit.faceGlow * (1 + 0.25 * speaking * pulse)

    draw()
    if (settled) holdStill()
  }

  // A paused robot has no frames, so its eyes get their own: the face only,
  // with the body held as it stands, until the eyes have arrived. A living
  // face also finishes its blink, and a mouth shuts.
  const faceBusy = (): boolean => face.gazing || mouth?.open === true
  const gazeStep = (): void => {
    gazeFrame = 0
    if (!paused || settleLeft > 0 || !faceBusy()) return
    timer.update()
    const delta = Math.min(timer.getDelta(), 0.1)
    const mouthMoved = mouth?.open === true
    mouth?.update(delta, 0, 0)
    living?.aim(delta, camera)
    if (face.update(delta, speaking)) faceTexture.needsUpdate = true
    else if (!mouthMoved) return again()
    draw()
    again()
  }
  const again = (): void => {
    if (faceBusy()) gazeFrame = requestAnimationFrame(gazeStep)
  }
  const holdStill = (): void => {
    renderer.setAnimationLoop(null)
    if (faceBusy() && gazeFrame === 0) gazeFrame = requestAnimationFrame(gazeStep)
  }

  // Draw once now: a robot that starts paused or in a background tab must not be blank.
  frame()
  renderer.setAnimationLoop(frame)

  return {
    setFraming(next) {
      if (spec.views[next] === view) return
      view = spec.views[next]
      wide = 0
      aim(wide)
      // A robot holding still draws no frames of its own: show the change now.
      if (paused && settleLeft === 0) draw()
    },
    glow: bloom ? kit.bloom?.strength : undefined,
    setGlow(strength) {
      if (!bloom) return
      bloom.setStrength(strength)
      // A robot holding still draws no frames of its own: show the change now.
      if (paused && settleLeft === 0) draw()
    },
    setExpression(expression) {
      face.setExpression(expression)
    },
    playGesture(gesture) {
      if (bodyStill) return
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
      living?.setStill(paused)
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
            current.paused = bodyStill
          } else {
            play('idle')
          }
        }
        settling = undefined
        timer.update() // drop the time spent paused
        renderer.setAnimationLoop(frame)
      }
    },
    setBodyStill(value) {
      if (value === bodyStill) return
      bodyStill = value
      const idle = actions.get(spec.clips.idle)
      // Resting already: it stops, or goes on, just where it is.
      if (current && current === idle) current.paused = value
      else if (value && current) play('idle')
    },
    setMouth(shape) {
      mouthShape = shape
    },
    setGaze(x, y, head = false) {
      if (living) living.setGaze(x, y, head)
      else face.setGaze(x, y)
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
      releaseModel(gltf)
      faceTexture.dispose()
      colours?.dispose()
      environment.dispose()
      bloom?.dispose()
      renderer.dispose()
      // dispose() keeps the graphics context alive; browsers allow only a few.
      renderer.forceContextLoss()
    },
  }
}

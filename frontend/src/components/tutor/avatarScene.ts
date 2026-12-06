import {
  ACESFilmicToneMapping,
  AnimationAction,
  AnimationMixer,
  DirectionalLight,
  LoopOnce,
  LoopRepeat,
  Mesh,
  MeshPhysicalMaterial,
  PerspectiveCamera,
  PMREMGenerator,
  Scene,
  Timer,
  WebGLRenderer,
} from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js'
import modelUrl from '@/assets/tutor/robot.glb?url'
import {
  BLINK_SECONDS,
  blinkDelay,
  blinkOpenness,
  type Clip,
  clipAfter,
  CROSSFADE_SECONDS,
  type Gesture,
  loops,
  REST_CLIP,
} from './avatarMachine'
import { applyPreset, createVisorUniforms, installVisor } from './visorMaterial'
import { easeStep, type Expression, mixPreset, VISOR_PRESETS, type VisorPreset } from './visorPresets'

export interface AvatarScene {
  setExpression(expression: Expression): void
  playGesture(gesture: Gesture): void
  /** 0 to 1: how strongly the visor pulses, for "speaking". */
  setSpeaking(level: number): void
  setPaused(paused: boolean): void
  dispose(): void
}

const MAX_PIXEL_RATIO = 1.5
const EXPRESSION_EASE_PER_SECOND = 10

/**
 * Loads the robot onto `canvas` and starts it idling. The canvas is
 * transparent, so the page's own background shows behind the robot.
 */
export async function createAvatarScene(canvas: HTMLCanvasElement): Promise<AvatarScene> {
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
  camera.position.set(0.28, 0.46, 2.25)
  camera.lookAt(0, 0.4, 0)

  let gltf
  try {
    gltf = await new GLTFLoader().loadAsync(modelUrl)
  } catch (error) {
    environment.dispose()
    renderer.dispose()
    throw error
  }
  scene.add(gltf.scene)

  let shown: VisorPreset = VISOR_PRESETS.neutral
  let target: VisorPreset = VISOR_PRESETS.neutral
  const uniforms = createVisorUniforms(shown)
  gltf.scene.traverse((object) => {
    if (object instanceof Mesh && object.material instanceof MeshPhysicalMaterial) {
      if (object.material.name === 'FaceScreen') installVisor(object.material, uniforms)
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
  }
  const observer = new ResizeObserver(resize)
  observer.observe(canvas)
  resize()

  const timer = new Timer()
  let speaking = 0
  let time = 0
  let scanShift = 0
  let nextBlink = blinkDelay(Math.random())
  let blinkAt = -1

  const frame = (): void => {
    timer.update()
    const delta = Math.min(timer.getDelta(), 0.1)
    time += delta
    mixer.update(delta)

    shown = mixPreset(shown, target, easeStep(EXPRESSION_EASE_PER_SECOND, delta))
    if (blinkAt < 0 && time >= nextBlink) blinkAt = time
    let open = 1
    if (blinkAt >= 0) {
      open = blinkOpenness(time - blinkAt)
      if (time - blinkAt >= BLINK_SECONDS) {
        blinkAt = -1
        nextBlink = time + blinkDelay(Math.random())
      }
    }
    scanShift = (scanShift + shown.scan * delta) % 1
    uniforms.uScanShift.value = scanShift
    const pulse = 1 + 0.3 * speaking * (0.5 + 0.5 * Math.sin(time * 14))
    applyPreset(uniforms, shown, open, pulse)

    renderer.render(scene, camera)
  }
  renderer.setAnimationLoop(frame)

  return {
    setExpression(expression) {
      target = VISOR_PRESETS[expression]
    },
    playGesture(gesture) {
      play(gesture)
    },
    setSpeaking(level) {
      speaking = Math.min(1, Math.max(0, level))
    },
    setPaused(paused) {
      if (paused) {
        renderer.setAnimationLoop(null)
      } else {
        timer.update() // drop the time spent paused
        renderer.setAnimationLoop(frame)
      }
    },
    dispose() {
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
      environment.dispose()
      renderer.dispose()
      // dispose() keeps the graphics context alive; browsers allow only a few.
      renderer.forceContextLoss()
    },
  }
}

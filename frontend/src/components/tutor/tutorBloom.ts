import {
  type Camera,
  Color,
  CustomBlending,
  HalfFloatType,
  type Light,
  type MeshStandardMaterial,
  type Object3D,
  OneFactor,
  OneMinusSrcAlphaFactor,
  OneMinusSrcColorFactor,
  type Scene,
  ShaderMaterial,
  Vector2,
  type WebGLRenderer,
  WebGLRenderTarget,
} from 'three'
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js'
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js'

/** How much a character's glowing parts spill light past its outline. */
export interface BloomSettings {
  /** How bright the spilled light is. 0 gives the plain picture. */
  strength: number
  /** How far it spreads, 0 to 1. */
  radius: number
  /** Scales the face screen's part in the glow, so the eyes stay sharp. Default 1. */
  face?: number
}

export interface TutorBloom {
  /** Draws one frame: the scene as always, then its glow on top. */
  render(): void
  /** Call after the renderer's own setSize, with the canvas's CSS size. */
  setSize(width: number, height: number): void
  /** Changes how bright the spilled light is, from the next frame. */
  setStrength(strength: number): void
  dispose(): void
}

/** The glow is blurred in a small picture this many pixels tall, whatever the canvas size. */
export const BLOOM_REFERENCE_HEIGHT = 280

/**
 * The size of the small picture the glow is blurred in. Its height is fixed, so the glow is the
 * same part of the tutor at 84 px as at 420 px, and blurring it costs the same at every size.
 */
export function bloomTargetSize(width: number, height: number): { width: number; height: number } {
  if (!(width > 0) || !(height > 0)) return { width: 1, height: 1 }
  return {
    width: Math.max(1, Math.round((BLOOM_REFERENCE_HEIGHT * width) / height)),
    height: BLOOM_REFERENCE_HEIGHT,
  }
}

/** Whether this GPU can draw into the float pictures the glow needs. */
export function supportsBloom(renderer: Pick<WebGLRenderer, 'extensions'>): boolean {
  return (
    renderer.extensions.has('EXT_color_buffer_half_float') || renderer.extensions.has('EXT_color_buffer_float')
  )
}

// Draws the blurred light over the finished picture. The light gets the renderer's own tone
// mapping and sRGB step, like everything else on the canvas. Its alpha is its brightest channel,
// so outside the tutor's outline it is a see-through colour that the page shows through. Inside
// the outline it is screened on, which brightens without ever passing white. Over the outer 6% of
// the canvas the light fades to nothing, so a glow that reaches the edge thins out and is never
// cut off in a straight line.
const GLOW_VERTEX = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }`
const GLOW_FRAGMENT = /* glsl */ `
  uniform sampler2D glow;
  varying vec2 vUv;
  void main() {
    vec2 fromEdge = smoothstep(0.0, 0.06, min(vUv, 1.0 - vUv));
    gl_FragColor = vec4(texture2D(glow, vUv).rgb * fromEdge.x * fromEdge.y, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    gl_FragColor.rgb = clamp(gl_FragColor.rgb, 0.0, 1.0);
    gl_FragColor.a = max(gl_FragColor.r, max(gl_FragColor.g, gl_FragColor.b));
  }`

/**
 * Makes the glow for one scene, or nothing when the GPU cannot do it. It does not catch its own
 * errors: wrap the call, and draw plainly when it throws or returns nothing.
 *
 * Each frame is drawn in three steps. First the scene with every light and the environment at 0,
 * into a small picture: only what a material emits shows, and the dark body still hides what is
 * behind it. Then that picture is blurred. Last the scene is drawn onto the canvas exactly as
 * without bloom, and only the blurred light is laid over it. So the glow can add to the picture
 * but never change what is under it, and at strength 0 the frame is the plain one.
 *
 * The lights are the ones in the scene when this is called. A material that needs no light (a
 * basic material) shows in full in the first step, and so would glow.
 */
export function createTutorBloom(
  renderer: WebGLRenderer,
  scene: Scene,
  camera: Camera,
  settings: BloomSettings,
  faceMaterials: readonly MeshStandardMaterial[],
): TutorBloom | undefined {
  if (!supportsBloom(renderer)) return undefined

  const lights: Light[] = []
  scene.traverse((object: Object3D) => {
    if ((object as Light).isLight) lights.push(object as Light)
  })

  // The emission-only picture is twice the blur's size: the blur starts by halving it, which
  // also smooths its edges.
  const canvasSize = renderer.getSize(new Vector2())
  const blurSize = bloomTargetSize(canvasSize.x, canvasSize.y)
  const emission = new WebGLRenderTarget(blurSize.width * 2, blurSize.height * 2, { type: HalfFloatType })
  const blur = new UnrealBloomPass(
    new Vector2(blurSize.width * 2, blurSize.height * 2),
    settings.strength,
    settings.radius,
    0,
  )
  // The pass mixes its blurred pictures into this one before it does anything else with them.
  // It is the light alone, without the picture it was made from.
  const blurred = blur.renderTargetsHorizontal[0]
  const glow = new ShaderMaterial({
    uniforms: { glow: { value: blurred.texture } },
    vertexShader: GLOW_VERTEX,
    fragmentShader: GLOW_FRAGMENT,
    blending: CustomBlending,
    blendSrc: OneFactor,
    blendDst: OneMinusSrcColorFactor,
    blendSrcAlpha: OneFactor,
    blendDstAlpha: OneMinusSrcAlphaFactor,
    depthTest: false,
    depthWrite: false,
    transparent: true,
  })
  const quad = new FullScreenQuad(glow)

  const face = settings.face ?? 1
  const clearColor = new Color()
  const black = new Color(0, 0, 0)

  /** The scene with nothing but its own emission, into the small picture. */
  function drawEmission(): void {
    const lightLevels = lights.map((light) => light.intensity)
    const faceLevels = faceMaterials.map((material) => material.emissiveIntensity)
    const environment = scene.environmentIntensity
    const target = renderer.getRenderTarget()
    const clearAlpha = renderer.getClearAlpha()
    renderer.getClearColor(clearColor)
    try {
      for (const light of lights) light.intensity = 0
      for (const material of faceMaterials) material.emissiveIntensity *= face
      scene.environmentIntensity = 0
      renderer.setClearColor(black, 0)
      renderer.setRenderTarget(emission)
      renderer.clear()
      renderer.render(scene, camera)
    } finally {
      lights.forEach((light, i) => {
        light.intensity = lightLevels[i]
      })
      faceMaterials.forEach((material, i) => {
        material.emissiveIntensity = faceLevels[i]
      })
      scene.environmentIntensity = environment
      renderer.setClearColor(clearColor, clearAlpha)
      renderer.setRenderTarget(target)
    }
  }

  return {
    render() {
      const target = renderer.getRenderTarget()
      const autoClear = renderer.autoClear
      try {
        drawEmission()
        // The pass reads and writes its own pictures; the two buffers it asks for are the
        // emission picture (it adds the light back onto it at the end, which nothing uses).
        blur.render(renderer, emission, emission, 0, false)
        renderer.setRenderTarget(target)
        renderer.render(scene, camera)
        renderer.autoClear = false
        quad.render(renderer)
      } finally {
        renderer.autoClear = autoClear
        renderer.setRenderTarget(target)
      }
    },
    setSize(width, height) {
      const size = bloomTargetSize(width, height)
      emission.setSize(size.width * 2, size.height * 2)
      blur.setSize(size.width * 2, size.height * 2)
    },
    setStrength(strength) {
      blur.strength = Math.max(0, strength)
    },
    dispose() {
      emission.dispose()
      blur.dispose()
      glow.dispose()
      quad.dispose()
    },
  }
}

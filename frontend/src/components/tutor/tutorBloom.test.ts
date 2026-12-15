import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import type { Camera, Scene, WebGLRenderer } from 'three'
import { describe, expect, it, vi } from 'vitest'
import { BLOOM_REFERENCE_HEIGHT, bloomTargetSize, createTutorBloom, supportsBloom } from './tutorBloom'

/** A renderer that has only the named WebGL extensions. */
function rendererWith(...extensions: string[]): WebGLRenderer {
  return { extensions: { has: (name: string) => extensions.includes(name) } } as unknown as WebGLRenderer
}

describe('bloomTargetSize', () => {
  it('is always the reference height, with the width from the canvas shape', () => {
    expect(bloomTargetSize(420, 560)).toEqual({ width: 210, height: 280 })
    expect(bloomTargetSize(84, 105)).toEqual({ width: 224, height: 280 })
  })

  it('does not depend on the pixel ratio', () => {
    expect(bloomTargetSize(126, 158).height).toBe(BLOOM_REFERENCE_HEIGHT)
  })

  it('gives one pixel for a canvas with no size', () => {
    expect(bloomTargetSize(0, 560)).toEqual({ width: 1, height: 1 })
    expect(bloomTargetSize(420, 0)).toEqual({ width: 1, height: 1 })
    expect(bloomTargetSize(-4, -4)).toEqual({ width: 1, height: 1 })
  })
})

describe('supportsBloom', () => {
  it('is false when the GPU cannot draw into a float picture', () => {
    expect(supportsBloom(rendererWith())).toBe(false)
  })

  it('is true with either float extension', () => {
    expect(supportsBloom(rendererWith('EXT_color_buffer_half_float'))).toBe(true)
    expect(supportsBloom(rendererWith('EXT_color_buffer_float'))).toBe(true)
  })
})

describe('createTutorBloom', () => {
  it('makes nothing, and touches neither scene nor camera, when bloom is not supported', () => {
    const touched = vi.fn()
    const untouchable = new Proxy({}, { get: touched, set: touched }) as unknown
    const bloom = createTutorBloom(
      rendererWith(), untouchable as Scene, untouchable as Camera, { strength: 0.2, radius: 0.2 }, [],
    )
    expect(bloom).toBeUndefined()
    expect(touched).not.toHaveBeenCalled()
  })
})

// The kits are not exported, so these read the scene's source, as characters.test.ts reads files.
describe('the tutor scene', () => {
  const source = readFileSync(resolve(__dirname, 'avatarScene.ts'), 'utf8')

  it('lets a character ask for bloom', () => {
    expect(source).toMatch(/^ {2}bloom\?: BloomSettings$/m)
  })

  it('turns bloom on for the four faceted robots, each at its own strength, and not for Floater', () => {
    // Strengths picked from each character's review sheet (tripo-models run.py NAME review).
    const strengths = [...source.matchAll(/^ {4}bloom: \{ strength: ([\d.]+), radius: 0\.4, face: 0\.5 \},$/gm)].map((m) =>
      Number(m[1]),
    )
    expect(strengths).toEqual([0.3, 0.4, 0.4, 0.2]) // robot (Alto), orb, shard, joe, in KITS order
    const floater = source.slice(source.indexOf('  floater: {'), source.indexOf('  orb: {'))
    expect(floater).not.toMatch(/bloom:/)
  })

  it('fetches the bloom code only for a character that asks for it', () => {
    expect(source).toMatch(/kit\.bloom \? import\('\.\/tutorBloom'\)/)
    expect(source.match(/(?<!typeof )import\('\.\/tutorBloom'\)/g)).toHaveLength(1)
    expect(source).not.toMatch(/^import \{[^}]*\} from '\.\/tutorBloom'/m)
  })

  it('starts fetching the bloom code before the model, so the tutor does not wait for it afterwards', () => {
    const fetched = source.indexOf("import('./tutorBloom')")
    const loaded = source.indexOf('await Promise.allSettled([')
    expect(fetched).toBeGreaterThan(-1)
    expect(fetched).toBeLessThan(loaded)
  })

  it('draws the tutor plainly when a glow frame throws, and gives the glow up', () => {
    expect(source).toMatch(/try \{\s+bloom\.render\(\)\s+return\s+\} catch \{\s+bloom\.dispose\(\)\s+bloom = undefined\s+\}/)
  })
})

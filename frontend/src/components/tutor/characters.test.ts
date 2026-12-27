import { existsSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { type Character, CHARACTERS, CHARACTER_SPECS, clipLoops, DEFAULT_CHARACTER, isCharacter } from './characters'
import { MOUTH_BONES } from './mouth'

interface GltfJson {
  animations: { name: string }[]
  extensionsRequired?: string[]
  nodes: { name?: string }[]
  images?: { uri?: string; bufferView?: number }[]
}

const TUTOR_ASSETS = resolve(__dirname, '../../assets/tutor')

/** The JSON part of a .glb file. */
function gltfJson(file: string): GltfJson {
  const bytes = readFileSync(resolve(TUTOR_ASSETS, file))
  const jsonLength = bytes.readUInt32LE(12)
  return JSON.parse(bytes.subarray(20, 20 + jsonLength).toString('utf8')) as GltfJson
}

/** The names of the clips inside a .glb file. */
function clipsIn(file: string): string[] {
  return gltfJson(file).animations.map((animation) => animation.name)
}

const MODEL_FILES: Record<Character, string> = {
  robot: 'robot.glb',
  floater: 'floater.glb',
  orb: 'orb.glb',
  shard: 'shard.glb',
  joe: 'joe.glb',
}

describe.each(CHARACTERS)('%s', (character) => {
  const spec = CHARACTER_SPECS[character]

  // A clip name the model lacks makes the gesture do nothing, without an error.
  it('names only clips its model file has', () => {
    const inModel = clipsIn(MODEL_FILES[character])
    for (const clip of Object.values(spec.clips)) expect(inModel).toContain(clip)
  })

  // The loader has no MeshoptDecoder: it compiles WebAssembly, which the
  // site's script-src blocks, so a meshopt model would load only in development.
  it('needs no meshopt decoder', () => {
    expect(gltfJson(MODEL_FILES[character]).extensionsRequired ?? []).not.toContain('EXT_meshopt_compression')
  })

  // The loader reads a picture stored inside the model through fetch() on a
  // blob: address, which the site's connect-src blocks: the model would load
  // with no colours. A picture in a file of its own comes from the site.
  it('keeps its textures in files beside the model, not inside it', () => {
    // The scene sends each request to the built file by the name the model gives it.
    const scene = readFileSync(resolve(__dirname, 'avatarScene.ts'), 'utf8')
    for (const image of gltfJson(MODEL_FILES[character]).images ?? []) {
      expect(image.bufferView).toBeUndefined()
      expect(image.uri).toMatch(/^[\w.-]+$/)
      expect(existsSync(resolve(TUTOR_ASSETS, image.uri as string))).toBe(true)
      expect(scene).toContain(`'${image.uri}': `)
    }
  })

  it('has a clip of its own for each of its gestures', () => {
    const own = spec.gestures.map((gesture) => spec.clips[gesture])
    expect(new Set(own).size).toBe(spec.gestures.length)
    expect(own).not.toContain(spec.clips.idle)
  })

  it('repeats only its resting clip', () => {
    expect(clipLoops(spec, spec.clips.idle)).toBe(true)
    for (const gesture of spec.gestures) expect(clipLoops(spec, spec.clips[gesture])).toBe(false)
  })
})

describe.each(['robot', 'joe'] as const)('%s, who talks', (character) => {
  // Without them his mouth stays shut, and Alto's head does not turn, with no error.
  it('has the bones that move his head and his mouth', () => {
    const bones = gltfJson(MODEL_FILES[character]).nodes.map((node) => node.name?.replace('.', ''))
    for (const bone of ['head', ...MOUTH_BONES]) expect(bones).toContain(bone)
  })
})

describe('holding still', () => {
  // The robot in real lessons stops as it stands; only Floater and Joe ease to rest.
  it('eases Floater and Joe to rest, well inside the time they may move, and not the robot', () => {
    expect(CHARACTER_SPECS.robot.settleSeconds).toBe(0)
    expect(CHARACTER_SPECS.orb.settleSeconds).toBe(0)
    for (const character of ['floater', 'joe'] as const) {
      expect(CHARACTER_SPECS[character].settleSeconds).toBeGreaterThan(0)
      expect(CHARACTER_SPECS[character].settleSeconds).toBeLessThan(1)
    }
  })
})

describe('Floater', () => {
  it('answers the gestures lessons ask of the robot with his nearest clips', () => {
    const { clips } = CHARACTER_SPECS.floater
    expect(clips.happy_hop).toBe(clips.cheer)
    expect(clips.turn_point_up).toBe(clips.spin)
  })
})

describe('choosing a tutor', () => {
  it('knows the tutors by id and nothing else', () => {
    for (const character of CHARACTERS) expect(isCharacter(character)).toBe(true)
    for (const value of ['', 'ORB', 'dragon', null, undefined, 3]) expect(isCharacter(value)).toBe(false)
    expect(isCharacter(DEFAULT_CHARACTER)).toBe(true)
  })

  it('gives each tutor a short name for the picker', () => {
    const names = CHARACTERS.map((character) => CHARACTER_SPECS[character].name)
    expect(new Set(names).size).toBe(CHARACTERS.length)
    for (const name of names) expect(name.length).toBeLessThanOrEqual(12)
  })
})

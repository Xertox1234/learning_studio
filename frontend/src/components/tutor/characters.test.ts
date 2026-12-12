import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { type Character, CHARACTERS, CHARACTER_SPECS, clipLoops, DEFAULT_CHARACTER, isCharacter } from './characters'

interface GltfJson {
  animations: { name: string }[]
  extensionsRequired?: string[]
}

/** The JSON part of a .glb file. */
function gltfJson(file: string): GltfJson {
  const bytes = readFileSync(resolve(__dirname, '../../assets/tutor', file))
  const jsonLength = bytes.readUInt32LE(12)
  return JSON.parse(bytes.subarray(20, 20 + jsonLength).toString('utf8')) as GltfJson
}

/** The names of the clips inside a .glb file. */
function clipsIn(file: string): string[] {
  return gltfJson(file).animations.map((animation) => animation.name)
}

const MODEL_FILES: Record<Character, string> = { robot: 'robot.glb', floater: 'floater.glb', orb: 'orb.glb' }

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

describe('holding still', () => {
  // The robot in real lessons stops as it stands; only Floater eases to rest.
  it('eases Floater to rest, well inside the time he may move, and not the robot', () => {
    expect(CHARACTER_SPECS.robot.settleSeconds).toBe(0)
    expect(CHARACTER_SPECS.orb.settleSeconds).toBe(0)
    expect(CHARACTER_SPECS.floater.settleSeconds).toBeGreaterThan(0)
    expect(CHARACTER_SPECS.floater.settleSeconds).toBeLessThan(1)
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

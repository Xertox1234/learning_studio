import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createEffects } from './effects'

const started: number[] = []
let state = 'suspended'
class FakeContext {
  destination = {}
  get state() {
    return state
  }
  resume = vi.fn(async () => {
    state = 'running'
  })
  decodeAudioData = async (raw: ArrayBuffer) => ({ size: raw.byteLength })
  createGain = () => ({ gain: { value: 1 }, connect: (to: unknown) => to })
  createBufferSource = () => ({ buffer: null, connect: (to: unknown) => to, start: () => started.push(1) })
}

beforeEach(() => {
  started.length = 0
  state = 'suspended'
  vi.stubGlobal('AudioContext', FakeContext)
  vi.stubGlobal('fetch', vi.fn(async () => new Response(new ArrayBuffer(8))))
})
afterEach(() => vi.unstubAllGlobals())

describe('the sounds of a session', () => {
  it('are silent before the tap, and heard after it', async () => {
    const effects = createEffects()
    effects.play('tick')
    await effects.unlock()
    effects.play('tick')
    expect(started).toHaveLength(1)
  })

  it('are silent when sound is off', async () => {
    const effects = createEffects()
    await effects.unlock()
    effects.setSound(false)
    effects.play('right')
    expect(started).toHaveLength(0)
  })

  it('that did not load are left out, and stop nothing', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => Promise.reject(new Error('gone'))))
    const effects = createEffects()
    await effects.unlock()
    expect(() => effects.play('done')).not.toThrow()
    expect(started).toHaveLength(0)
  })

  it('come back after something else took the sound away, such as a call', async () => {
    const effects = createEffects()
    await effects.unlock()
    state = 'interrupted'
    effects.play('tick')
    expect(state).toBe('running')
  })
})

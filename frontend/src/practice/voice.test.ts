import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { type Clock, createClock } from './clock'
import type { Line } from './script'
import { createVoice, STALL_MS, type Voice } from './voice'

const line = (name: string, duration = 2): Line => ({ say: name, audio: `/media/${name}.mp3`, duration, mouth: Array.from({ length: duration * 30 }, () => [80, 20]).flat() })

/** A recording that plays with the clock of the test, unless told otherwise. */
class FakeAudio {
  static made: FakeAudio[] = []
  static refuse: DOMException | null = null
  src = ''
  preload = ''
  muted = false
  currentTime = 0
  playing = false
  onplaying: (() => void) | null = null
  onended: (() => void) | null = null
  onerror: (() => void) | null = null
  constructor() {
    FakeAudio.made.push(this)
  }
  play = vi.fn(() => {
    if (FakeAudio.refuse) return Promise.reject(FakeAudio.refuse)
    this.playing = true
    return Promise.resolve()
  })
  pause = vi.fn(() => {
    this.playing = false
  })
  /** This much of it is heard. */
  async hear(seconds: number): Promise<void> {
    this.onplaying?.()
    for (let t = 0; t < seconds; t += 0.1) {
      await vi.advanceTimersByTimeAsync(100)
      if (this.playing) this.currentTime += 0.1
    }
  }
}

let clock: Clock
let voice: Voice
const element = (): FakeAudio => FakeAudio.made[0]
const say = (said: Line): { over: boolean } => {
  const seen = { over: false }
  element().currentTime = 0
  void voice.say(said).then(() => (seen.over = true))
  return seen
}

beforeEach(() => {
  vi.useFakeTimers()
  FakeAudio.made = []
  FakeAudio.refuse = null
  vi.stubGlobal('Audio', FakeAudio)
  clock = createClock()
  voice = createVoice(clock)
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

describe('a line', () => {
  it('ends when its recording ends', async () => {
    const seen = say(line('a'))
    expect(element().src).toBe('/media/a.mp3')
    await element().hear(2)
    expect(seen.over).toBe(false)
    element().onended!()
    await vi.advanceTimersByTimeAsync(300)
    expect(seen.over).toBe(true)
  })

  it('ends when the learner hurries it, and is not heard any more', async () => {
    const seen = say(line('a'))
    await element().hear(0.5)
    clock.hurry()
    await vi.advanceTimersByTimeAsync(0)
    expect(seen.over).toBe(true)
    expect(element().playing).toBe(false)
  })

  it('ends when another begins', async () => {
    const first = say(line('a'))
    await element().hear(0.5)
    const second = say(line('b'))
    await vi.advanceTimersByTimeAsync(0)
    expect([first.over, second.over]).toEqual([true, false])
    expect(element().src).toBe('/media/b.mp3')
    expect(element().playing).toBe(true)
  })

  it('stops when the session is paused and goes on from there, however long it takes', async () => {
    const seen = say(line('a'))
    await element().hear(0.5)
    clock.pause()
    expect(element().playing).toBe(false)
    expect(voice.mouth()).toEqual([0, 0])
    await vi.advanceTimersByTimeAsync(STALL_MS * 3)
    expect(seen.over).toBe(false)
    clock.resume()
    expect(element().playing).toBe(true)
    expect(voice.mouth()[0]).toBeGreaterThan(0)
  })

  it('that begins while paused is not heard before the session goes on', () => {
    clock.pause()
    say(line('a'))
    expect(element().playing).toBe(false)
    clock.resume()
    expect(element().playing).toBe(true)
  })
})

describe('a recording that fails', () => {
  it('leaves the words for as long as they take to say', async () => {
    const seen = say(line('a'))
    element().onerror!()
    await vi.advanceTimersByTimeAsync(1900)
    expect(seen.over).toBe(false)
    expect(voice.mouth()).toEqual([0, 0])
    await vi.advanceTimersByTimeAsync(400)
    expect(seen.over).toBe(true)
  })

  it('by never starting is given up', async () => {
    const seen = say(line('a', 6))
    await vi.advanceTimersByTimeAsync(5900)
    expect(seen.over).toBe(false)
    await vi.advanceTimersByTimeAsync(600)
    expect(seen.over).toBe(true)
  })

  it('by stopping halfway is given up', async () => {
    const seen = say(line('a', 2))
    await element().hear(1)
    element().playing = false
    await vi.advanceTimersByTimeAsync(STALL_MS - 600)
    expect(seen.over).toBe(false)
    await vi.advanceTimersByTimeAsync(1200)
    expect(seen.over).toBe(true)
  })

  it('by being refused is given up', async () => {
    FakeAudio.refuse = new DOMException('', 'NotAllowedError')
    const seen = say(line('a'))
    await vi.advanceTimersByTimeAsync(2300)
    expect(seen.over).toBe(true)
  })

  it('says the next line all the same', async () => {
    say(line('a'))
    element().onerror!()
    await vi.advanceTimersByTimeAsync(2300)
    say(line('b'))
    await element().hear(0.2)
    expect(voice.mouth()[0]).toBeGreaterThan(0)
  })
})

describe('the mouth', () => {
  it('is shut when nobody speaks, and follows the recording', async () => {
    expect(voice.mouth()).toEqual([0, 0])
    say(line('a'))
    expect(voice.mouth()).toEqual([0, 0]) // not heard yet
    await element().hear(0.5)
    expect(voice.mouth()).toEqual([0.8, 0.2])
    element().onended!()
    expect(voice.mouth()).toEqual([0, 0])
  })
})

describe('sound', () => {
  it('switched off keeps the timing and the mouth', async () => {
    voice.setSound(false)
    const seen = say(line('a'))
    expect(element().muted).toBe(true)
    await element().hear(0.5)
    expect(voice.mouth()[0]).toBe(0.8)
    voice.setSound(true)
    expect(element().muted).toBe(false)
    expect(seen.over).toBe(false)
  })

  it('is unlocked by the tap, silently, in the element every line uses', () => {
    voice.prepare([line('a'), line('b')])
    expect(FakeAudio.made.slice(1).map((ahead) => ahead.src)).toEqual(['/media/a.mp3', '/media/b.mp3'])
    voice.unlock()
    expect(element().play).toHaveBeenCalledTimes(1)
    expect(element().src).toBe('/media/a.mp3')
    expect(element().playing).toBe(false)
    expect(element().muted).toBe(false)
  })

  it('stays off when it was off before the tap', () => {
    voice.setSound(false)
    voice.prepare([line('a')])
    voice.unlock()
    expect(element().muted).toBe(true)
  })
})

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { VoiceLine } from './lessonVoice'
import { sayLine, START_MS } from './sayLine'

const line: VoiceLine = {
  when: 'opens', text: 'Hi you', marks: [], audio: '/media/a.mp3', starts: [0, 0.2, 0.4, 0.6, 0.8, 1], duration: 1.2, mouth: [],
}

class FakeAudio {
  static made: FakeAudio[] = []
  static refuse: DOMException | null = null
  src = ''
  currentTime = 0
  onplaying: (() => void) | null = null
  onended: (() => void) | null = null
  onerror: (() => void) | null = null
  pause = vi.fn()
  play = vi.fn(() => (FakeAudio.refuse ? Promise.reject(FakeAudio.refuse) : Promise.resolve()))
  constructor() {
    FakeAudio.made.push(this)
  }
}
class FakeWords {
  static last: FakeWords
  onstart: (() => void) | null = null
  onboundary: ((e: { charIndex: number }) => void) | null = null
  onend: (() => void) | null = null
  onerror: (() => void) | null = null
  constructor(readonly text: string) {
    FakeWords.last = this
  }
}
const speech = {
  voices: [] as { name: string; lang: string; localService: boolean }[],
  getVoices: () => speech.voices,
  speak: vi.fn(),
  cancel: vi.fn(),
}

describe('sayLine', () => {
  const reports = { onEnd: vi.fn(), onBlocked: vi.fn() }
  // The element is kept from line to line, so a fresh module gives each test its own.
  let say: typeof sayLine
  beforeEach(async () => {
    vi.useFakeTimers()
    vi.resetModules()
    FakeAudio.made = []
    FakeAudio.refuse = null
    speech.voices = [{ name: 'Daniel', lang: 'en-GB', localService: true }]
    vi.clearAllMocks()
    vi.stubGlobal('Audio', FakeAudio)
    vi.stubGlobal('SpeechSynthesisUtterance', FakeWords)
    vi.stubGlobal('speechSynthesis', speech)
    say = (await import('./sayLine')).sayLine
  })
  afterEach(() => {
    vi.useRealTimers()
    vi.unstubAllGlobals()
  })

  it('plays the recording and keeps its clock', () => {
    const saying = say(line, true, reports)
    const [audio] = FakeAudio.made
    expect(audio.src).toBe(line.audio)
    audio.onplaying?.()
    audio.currentTime = 0.7
    expect([saying.speaker, saying.time]).toEqual(['recording', 0.7])
    audio.onended?.()
    expect(reports.onEnd).toHaveBeenCalledOnce()
  })

  it('uses one sound element for every line, which a phone needs', () => {
    say(line, true, reports).stop()
    say({ ...line, audio: '/media/b.mp3' }, true, reports)
    expect(FakeAudio.made).toHaveLength(1)
    expect(FakeAudio.made[0].src).toBe('/media/b.mp3')
  })

  it('waits for a press when the browser allows no sound yet', async () => {
    FakeAudio.refuse = new DOMException('', 'NotAllowedError')
    say(line, true, reports)
    await vi.advanceTimersByTimeAsync(START_MS * 2)
    expect(reports.onBlocked).toHaveBeenCalledOnce()
    expect(speech.speak).not.toHaveBeenCalled()
    expect(reports.onEnd).not.toHaveBeenCalled()
  })

  it.each([
    ['that fails', () => FakeAudio.made[0].onerror?.()],
    ['that never starts', () => vi.advanceTimersByTime(START_MS)],
  ])("has the browser's voice say a recording %s", (_name, fail) => {
    const saying = say(line, true, reports)
    fail()
    expect(speech.speak).toHaveBeenCalledOnce()
    expect(FakeWords.last.text).toBe(line.text)
    FakeWords.last.onstart?.()
    FakeWords.last.onboundary?.({ charIndex: 3 })
    expect([saying.speaker, saying.time]).toEqual(['browser', 0.6])
    FakeWords.last.onend?.()
    expect(reports.onEnd).toHaveBeenCalledOnce()
  })

  it('goes through the line in silence with the sound off, or with no voice at all', () => {
    const saying = say(line, false, reports)
    expect(FakeAudio.made).toHaveLength(0)
    vi.advanceTimersByTime(700)
    expect(saying.speaker).toBe('nobody')
    expect(saying.time).toBeCloseTo(0.7)
    vi.advanceTimersByTime(500)
    expect(reports.onEnd).toHaveBeenCalledOnce()

    speech.voices = [{ name: 'Cloud', lang: 'en-US', localService: false }]
    say(line, true, reports)
    FakeAudio.made[0].onerror?.()
    expect(speech.speak).not.toHaveBeenCalled()
    vi.advanceTimersByTime(1200)
    expect(reports.onEnd).toHaveBeenCalledTimes(2)
  })

  it('stops at once and reports nothing more', async () => {
    const saying = say(line, true, reports)
    saying.stop()
    expect(FakeAudio.made[0].pause).toHaveBeenCalled()
    expect(FakeAudio.made[0].onended).toBeNull()
    await vi.advanceTimersByTimeAsync(START_MS * 2)
    expect(speech.speak).not.toHaveBeenCalled()
    expect(reports.onEnd).not.toHaveBeenCalled()
  })
})

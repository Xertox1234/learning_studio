import type { VoiceLine } from './lessonVoice'

// Says one line: his recording, else the browser's own voice, else in silence at the
// recording's pace, so what lights up on the card is the same whoever speaks.

/** Who is saying the line now. */
export type Speaker = 'recording' | 'browser' | 'nobody'

export interface Saying {
  /** Seconds into the line, on the recording's clock. */
  readonly time: number
  readonly speaker: Speaker
  /** Ends it at once. Nothing is reported afterwards. */
  stop(): void
}

interface Reports {
  /** The line was said to its end. */
  onEnd: () => void
  /** The browser allows no sound until the learner presses something. The line has not been said. */
  onBlocked: () => void
}

/** How long a recording, or the browser's voice, may take to be heard before the next way is tried. */
export const START_MS = 4000

// One element for every line. A phone lets a page start sound only in answer to a press,
// and then only in the element that press started.
let element: HTMLAudioElement | undefined

/** Fetches a recording before it is needed, so that he answers at once. */
export function fetchAhead(line: VoiceLine | undefined): void {
  if (!line) return
  const ahead = new Audio()
  ahead.preload = 'auto'
  ahead.src = line.audio
}

/** Browsers load their voices in the background; asking early has them ready. */
export function prepareBrowserVoice(): void {
  if ('speechSynthesis' in window) window.speechSynthesis.getVoices()
}

function browserVoice(): SpeechSynthesisVoice | undefined {
  if (!('speechSynthesis' in window)) return undefined
  // Only voices kept on the device: the others send the words to a server.
  const voices = window.speechSynthesis.getVoices().filter((v) => v.localService && v.lang.startsWith('en'))
  return voices.find((v) => /^(Daniel|Alex|Tom|Aaron|Samantha)/.test(v.name)) ?? voices[0]
}

export function sayLine(line: VoiceLine, sound: boolean, { onEnd, onBlocked }: Reports): Saying {
  let over = false
  let speaker: Speaker = 'nobody'
  let clock = (): number => 0
  /** Undoes the way of speaking in use, before another takes over or the line ends. */
  let release = (): void => {}

  const settle = (): void => {
    over = true
    release()
  }
  const end = (): void => {
    if (over) return
    settle()
    onEnd()
  }

  /** The recording's clock, kept by the time of day. */
  const walk = (from: number): (() => number) => {
    const began = performance.now()
    return () => Math.min(line.duration, from + (performance.now() - began) / 1000)
  }

  const inSilence = (): void => {
    if (over) return
    release()
    speaker = 'nobody'
    clock = walk(0)
    const timer = window.setTimeout(end, line.duration * 1000)
    release = () => window.clearTimeout(timer)
  }

  const byBrowser = (): void => {
    if (over) return
    release()
    const voice = browserVoice()
    if (!voice) return inSilence()
    const words = new SpeechSynthesisUtterance(line.text)
    words.voice = voice
    words.lang = voice.lang
    const watchdog = window.setTimeout(inSilence, START_MS)
    words.onstart = () => {
      window.clearTimeout(watchdog)
      speaker = 'browser'
      clock = walk(0)
    }
    words.onboundary = (event) => (clock = walk(line.starts[event.charIndex] ?? 0))
    words.onend = end
    words.onerror = inSilence
    release = () => {
      window.clearTimeout(watchdog)
      words.onstart = words.onboundary = words.onend = words.onerror = null
      window.speechSynthesis.cancel()
    }
    window.speechSynthesis.speak(words)
  }

  const byRecording = (): void => {
    const audio = (element ??= new Audio())
    const watchdog = window.setTimeout(byBrowser, START_MS)
    release = () => {
      window.clearTimeout(watchdog)
      audio.onplaying = audio.onended = audio.onerror = null
      audio.pause()
    }
    audio.onplaying = () => {
      window.clearTimeout(watchdog)
      speaker = 'recording'
    }
    audio.onended = end
    audio.onerror = byBrowser
    audio.src = line.audio
    clock = () => audio.currentTime
    audio.play()?.catch((error: unknown) => {
      if (over) return
      const name = error instanceof DOMException ? error.name : ''
      if (name === 'NotAllowedError') {
        settle()
        onBlocked()
      } else if (name !== 'AbortError') {
        // A file that will not load also reports `onerror`, which may have been first.
        if (audio.onerror === byBrowser) byBrowser()
      }
    })
  }

  if (sound) byRecording()
  else inSilence()

  return {
    get time() {
      return clock()
    },
    get speaker() {
      return speaker
    },
    stop() {
      if (!over) settle()
    },
  }
}

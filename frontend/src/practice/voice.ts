import { mouthAt } from '@/components/step-player/lessonVoice'
import type { Clock } from './clock'
import type { Line } from './script'

// Says the lines of a session, one at a time, by their recordings. Never by the browser's own voice:
// it is nobody's here. A recording that fails leaves the words up for as long as they take to say.

export interface Voice {
  /** Call in the learner's tap: a phone lets a page start sound only in answer to one. */
  unlock(): void
  /** Fetches these recordings ahead, and lets go of those fetched before. */
  prepare(lines: readonly Line[]): void
  /** Settles when the line has been said, when it is hurried, or when another begins. */
  say(line: Line): Promise<void>
  /** How open and how round the mouth is now, 0 to 1 each. */
  mouth(): readonly [number, number]
  setSound(on: boolean): void
}

/** How long a recording may stand still, at its start or halfway, before it is given up. */
export const STALL_MS = 4000
const LOOK_MS = 500
/** A breath after a line. */
const BREATH_MS = 180

export function createVoice(clock: Clock): Voice {
  // One element for every line: a phone allows sound only in the element the tap started.
  const audio = new Audio()
  let ahead: HTMLAudioElement[] = []
  let sound = true
  /** The line being said; `heard` while its recording can be believed. */
  let now: { line: Line; heard: boolean; end(): void } | null = null

  const start = (fail: () => void): void => {
    audio.play()?.catch((error: unknown) => {
      // Stopped before it began, by a pause or the next line: not a failure.
      if (!(error instanceof DOMException && error.name === 'AbortError')) fail()
    })
  }

  return {
    unlock() {
      if (ahead[0]) audio.src = ahead[0].src
      audio.muted = true
      audio.play()?.catch(() => {})
      audio.pause()
      audio.muted = !sound
    },
    prepare(lines) {
      ahead = lines.map((line) => {
        const recording = new Audio()
        recording.preload = 'auto'
        recording.src = line.audio
        return recording
      })
    },
    say(line) {
      now?.end()
      return new Promise((resolve) => {
        let failed = false
        const unwatch = clock.watch((paused) => {
          if (failed) return
          if (paused) audio.pause()
          else start(fail)
        })
        const me = {
          line,
          heard: false,
          end() {
            if (now !== me) return
            now = null
            unwatch()
            audio.onplaying = audio.onended = audio.onerror = null
            audio.pause()
            resolve()
          },
        }
        const fail = (): void => {
          if (now !== me) return
          failed = true
          me.heard = false
          audio.onplaying = audio.onended = audio.onerror = null
          audio.pause()
        }
        now = me
        audio.onplaying = () => (me.heard = true)
        audio.onerror = fail
        audio.onended = () => {
          me.heard = false
          audio.onended = null
          void clock.wait(BREATH_MS).then(me.end)
        }
        audio.src = line.audio
        if (!clock.paused) start(fail)

        // Looks at it twice a second: hurried, it ends; standing still, it is given up; and once
        // given up, the words stay until their time is over.
        const look = async (): Promise<void> => {
          let shown = 0
          let still = 0
          while (now === me) {
            const ms = failed ? Math.min(LOOK_MS, line.duration * 1000 + BREATH_MS - shown) : LOOK_MS
            if (ms <= 0) return me.end()
            const before = audio.currentTime
            if (await clock.wait(ms)) return me.end()
            shown += ms
            still = audio.currentTime === before ? still + ms : 0
            if (!failed && still >= STALL_MS && audio.onended) fail()
          }
        }
        void look()
      })
    },
    mouth: () => (now?.heard && !clock.paused ? mouthAt(now.line.mouth, audio.currentTime) : [0, 0]),
    setSound(on) {
      sound = on
      audio.muted = !on
    },
  }
}

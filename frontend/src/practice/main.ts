import { createCast } from './cast'
import { createClock } from './clock'
import { createEffects } from './effects'
import { play } from './play'
import './practice.css'
import type { Session } from './script'
import { createVoice } from './voice'

// The page between the phone app and a session. The app opens it in a web view, is told when it is
// ready, and hands it the session; each message either way carries a version.
// Contract 3 in docs/superpowers/plans/2026-12-31-practice-sessions.md.

const VERSION = 1
/** Larger text than this would cover the page. */
const LARGEST_TEXT = 1.3

interface Opening {
  version: number
  session: Session
  solved?: number
  firstTime?: number
  sound?: boolean
  textScale?: number
  /** How much of the screen the phone keeps for itself. Its web view doesn't say. */
  insets?: { top?: number; bottom?: number }
}

declare global {
  interface Window {
    /** The app's end: put there by the web view. */
    PracticeApp?: { postMessage(json: string): void }
    practiceSession?: { open(message: unknown): void; pause(): void }
  }
}

const readable = (message: unknown): message is Opening =>
  typeof message === 'object' &&
  message !== null &&
  (message as Opening).version === VERSION &&
  typeof (message as Opening).session === 'object'

// An iPhone's web view loses the first tap after a dragged piece has been taken out of the page,
// unless something on the page listens for touches. This does, and nothing more.
document.addEventListener('touchstart', () => {}, { passive: true })

const app = window.PracticeApp
if (app) {
  const tell = (type: string, more: object = {}): void => app.postMessage(JSON.stringify({ version: VERSION, type, ...more }))
  const clock = createClock()
  let opened = false

  const open = async (message: Opening): Promise<void> => {
    const scale = Math.min(LARGEST_TEXT, Math.max(1, message.textScale ?? 1))
    document.documentElement.style.setProperty('--text', String(scale))
    for (const side of ['top', 'bottom'] as const) {
      const inset = message.insets?.[side]
      if (typeof inset === 'number' && inset > 0) document.documentElement.style.setProperty(`--inset-${side}`, `${inset}px`)
    }
    document.querySelector<HTMLElement>('#alone')!.hidden = true
    document.querySelector<HTMLElement>('#app')!.hidden = false

    const still = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false
    const voice = createVoice(clock)
    await play(
      message.session,
      { solved: message.solved ?? 0, firstTime: message.firstTime ?? 0 },
      {
        part: (solved, firstTime) => tell('part', { solved, firstTime }),
        finished: (firstTime) => tell('finished', { firstTime }),
        close: () => tell('close'),
        sound: (on) => tell('sound', { on }),
      },
      {
        clock,
        voice,
        effects: createEffects(),
        cast: createCast(document.querySelector<HTMLElement>('#stage')!, clock, voice.mouth, still),
        sound: message.sound ?? true,
        still,
      },
    )
  }

  window.practiceSession = {
    open(message) {
      if (opened) return
      opened = true
      if (!readable(message)) return tell('failed')
      open(message).catch((error: unknown) => {
        console.error(error)
        tell('failed')
      })
    },
    pause: () => clock.pause(),
  }
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) clock.pause()
  })
  tell('ready')
}

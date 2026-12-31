import doneUrl from './sounds/done.wav?url'
import liftUrl from './sounds/lift.wav?url'
import placeUrl from './sounds/place.wav?url'
import rightUrl from './sounds/right.wav?url'
import tickUrl from './sounds/tick.wav?url'
import wrongUrl from './sounds/wrong.wav?url'

// The small sounds of a session, the same as the app's (mobile/assets/sounds). They come through
// Web Audio, so that they can sound over a voice and start at once.

const SOUNDS = { tick: tickUrl, place: placeUrl, lift: liftUrl, right: rightUrl, wrong: wrongUrl, done: doneUrl }
export type EffectName = keyof typeof SOUNDS

/** The owner found them right on the phone, but too loud at full volume. */
const VOLUME = 0.35

export interface Effects {
  /** Call in the learner's tap. Settles when the sounds are ready; it never fails. */
  unlock(): Promise<void>
  play(name: EffectName): void
  setSound(on: boolean): void
}

export function createEffects(): Effects {
  const fetched = Object.entries(SOUNDS).map(
    ([name, url]) => [name, fetch(url).then((answer) => answer.arrayBuffer()).catch(() => null)] as const,
  )
  const ready = new Map<string, AudioBuffer>()
  let context: AudioContext | undefined
  let sound = true

  return {
    async unlock() {
      if (context || typeof AudioContext === 'undefined') return
      // Heard on a phone switched to silent too, like a film (Safari only).
      const session = (navigator as { audioSession?: { type: string } }).audioSession
      if (session) session.type = 'playback'
      const made = (context = new AudioContext())
      void made.resume()
      await Promise.all(
        fetched.map(async ([name, raw]) => {
          try {
            const bytes = await raw
            if (bytes) ready.set(name, await made.decodeAudioData(bytes))
          } catch {
            // Without this sound, then.
          }
        }),
      )
    },
    play(name) {
      const buffer = ready.get(name)
      if (!sound || !context || !buffer) return
      // A phone call takes the sound away; it has to be asked for again.
      if (context.state !== 'running') void context.resume()
      const source = context.createBufferSource()
      const volume = context.createGain()
      source.buffer = buffer
      volume.gain.value = VOLUME
      source.connect(volume).connect(context.destination)
      source.start()
    },
    setSound(on) {
      sound = on
    },
  }
}

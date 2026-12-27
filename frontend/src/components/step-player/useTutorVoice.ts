import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { litMark, mouthAt, type LessonVoice, type VoiceLine } from './lessonVoice'
import { fetchAhead, prepareBrowserVoice, sayLine, type Saying } from './sayLine'
import type { StepStatus } from './StepFooter'

/** Where "sound off" and "hold still" are remembered on this device. */
export const SOUND_KEY = 'tutor-sound'
export const STILL_KEY = 'tutor-still'

/** How often what is lit is worked out again. */
const TICK_MS = 60
/** What is lit when he falls silent stays lit a moment longer. */
const LINGER_MS = 900

function stored(key: string): string | null {
  try {
    return window.localStorage.getItem(key)
  } catch {
    return null
  }
}

function store(key: string, value: string): void {
  try {
    window.localStorage.setItem(key, value)
  } catch {
    // Storage can be off (private mode, quota): the choice then lasts this visit.
  }
}

export interface TutorVoice {
  /** The line in his speech bubble: the one being said, or the last one. */
  line: VoiceLine | null
  /** Which of the line's marks is lit now. */
  mark: number | null
  talking: boolean
  /** The browser refused to start the sound by itself: he waits for a press. */
  blocked: boolean
  /** The browser's own voice is speaking, for which there are no mouth shapes. */
  babbling: boolean
  /** He has said something in this visit. */
  begun: boolean
  sound: boolean
  setSound: (on: boolean) => void
  still: boolean
  setStill: (still: boolean) => void
  again: () => void
  /** The learner is answering: he stops talking at once. */
  hush: () => void
  /** A check gave its verdict, or a card is waiting for one. */
  verdict: (status: StepStatus) => void
  /** The learner took a hint, counted from 1. */
  hint: (level: number) => void
  /** The mouth's shape at this moment, for a recording; null when there is none to follow. */
  mouth: () => readonly [number, number] | null
}

/**
 * Lets the tutor talk through a lesson. A card that opens is introduced once `ready`;
 * a verdict and a hint each get a line. `quiet`: nothing is said by itself, e.g. while
 * the hints panel has the place of his words. `opening` false: something else has just
 * introduced the card. `praiseWaits`: a right answer's line is held until it is false.
 */
export function useTutorVoice(
  voice: LessonVoice | null,
  cardKey: string | undefined,
  {
    ready,
    quiet,
    opening = true,
    praiseWaits = false,
  }: { ready: boolean; quiet: boolean; opening?: boolean; praiseWaits?: boolean },
): TutorVoice {
  const [said, setSaid] = useState<{ line: VoiceLine; state: 'idle' | 'talking' | 'blocked' } | null>(null)
  const [mark, setMark] = useState<number | null>(null)
  const [babbling, setBabbling] = useState(false)
  const [begun, setBegun] = useState(false)
  const [sound, chooseSound] = useState(() => stored(SOUND_KEY) !== 'off')
  const [still, chooseStill] = useState(() => stored(STILL_KEY) === 'on')

  const saying = useRef<{ line: VoiceLine; now: Saying; ticker: number } | null>(null)
  const fading = useRef(0)
  const latest = useRef({ sound, quiet, opening, praiseWaits })
  useEffect(() => {
    latest.current = { sound, quiet, opening, praiseWaits }
  }, [sound, quiet, opening, praiseWaits])

  /** Stops him and puts out what he lit. */
  const stop = useCallback(() => {
    window.clearTimeout(fading.current)
    if (saying.current) {
      window.clearInterval(saying.current.ticker)
      saying.current.now.stop()
      saying.current = null
    }
    setMark(null)
    setBabbling(false)
  }, [])

  const say = useCallback(
    (line: VoiceLine) => {
      stop()
      const finish = (state: 'idle' | 'blocked'): void => {
        if (saying.current) window.clearInterval(saying.current.ticker)
        saying.current = null
        setBabbling(false)
        setSaid({ line, state })
        if (state === 'idle') fading.current = window.setTimeout(() => setMark(null), LINGER_MS)
        else setMark(null)
      }
      setSaid({ line, state: 'talking' })
      setBegun(true)
      const now = sayLine(line, latest.current.sound, {
        onEnd: () => finish('idle'),
        onBlocked: () => finish('blocked'),
      })
      const ticker = window.setInterval(() => {
        setMark(litMark(line, now.time))
        setBabbling(now.speaker === 'browser')
      }, TICK_MS)
      saying.current = { line, now, ticker }
    },
    [stop],
  )

  const hush = useCallback(() => {
    if (!saying.current) return
    stop()
    setSaid((last) => last && { ...last, state: 'idle' })
  }, [stop])

  useEffect(prepareBrowserVoice, [])

  const lines = useMemo(() => voice?.lines.filter((line) => line.card === cardKey) ?? [], [voice, cardKey])
  const shared = useCallback(
    (when: VoiceLine['when']) => voice?.shared.filter((line) => line.when === when) ?? [],
    [voice],
  )
  const wrongs = useRef(0)
  /** The praise that waits. */
  const held = useRef<VoiceLine | null>(null)

  // The card opens: he says its line, or waits without words when it has none.
  useEffect(() => {
    if (!voice || !ready) return
    const opens = latest.current.opening ? lines.find((line) => line.when === 'opens') : undefined
    if (opens && !latest.current.quiet) say(opens)
    else setSaid(opens ? { line: opens, state: 'idle' } : null)
    if (latest.current.sound) {
      fetchAhead(lines.find((line) => line.when === 'right'))
      const wrong = shared('wrong')
      fetchAhead(wrong[wrongs.current % wrong.length])
    }
    return () => {
      stop()
      held.current = null
      // The next card may have to wait for its line, and these words are not about it.
      setSaid(null)
    }
  }, [voice, ready, lines, shared, say, stop])

  // His place is taken: he makes way at once.
  useEffect(() => {
    if (quiet) hush()
  }, [quiet, hush])

  /** Says it, or with his place taken only leaves it in the bubble. */
  const answer = useCallback(
    (line: VoiceLine | undefined) => {
      if (!line) return
      if (latest.current.quiet) setSaid({ line, state: 'idle' })
      else say(line)
    },
    [say],
  )

  useEffect(() => {
    const line = held.current
    if (praiseWaits || !line) return
    held.current = null
    answer(line)
  }, [praiseWaits, answer])

  // A footer reports its status whenever it is drawn anew; only a change is news.
  const judged = useRef<StepStatus>('answering')
  const verdict = useCallback(
    (status: StepStatus) => {
      if (judged.current === status) return
      judged.current = status
      if (status === 'correct') {
        const right = lines.find((line) => line.when === 'right')
        // Nothing to say about it: what he said before the answer must not run on over it.
        if (right && latest.current.praiseWaits) {
          held.current = right
          stop()
          setSaid(null) // "Not quite" must not stand beside a right answer
        } else if (right) answer(right)
        else hush()
      } else if (status === 'incorrect') {
        const wrong = shared('wrong')
        answer(wrong[wrongs.current % wrong.length])
        wrongs.current += 1
      }
    },
    [lines, shared, answer, hush, stop],
  )
  const hint = useCallback((level: number) => answer(shared('hint')[level - 1]), [shared, answer])

  const line = said?.line ?? null
  const again = useCallback(() => {
    if (line) say(line)
  }, [line, say])
  const setSound = useCallback(
    (on: boolean) => {
      latest.current.sound = on
      chooseSound(on)
      store(SOUND_KEY, on ? 'on' : 'off')
      if (on && line) say(line)
      else hush()
    },
    [line, say, hush],
  )
  const setStill = useCallback((next: boolean) => {
    chooseStill(next)
    store(STILL_KEY, next ? 'on' : 'off')
  }, [])
  const mouth = useCallback((): readonly [number, number] | null => {
    const now = saying.current
    if (!now || now.now.speaker === 'browser') return null
    return now.now.speaker === 'recording' ? mouthAt(now.line.mouth, now.now.time) : [0, 0]
  }, [])

  const state = said?.state
  return useMemo(
    () => ({
      line, mark, talking: state === 'talking', blocked: state === 'blocked', babbling, begun,
      sound, setSound, still, setStill, again, hush, verdict, hint, mouth,
    }),
    [line, mark, state, babbling, begun, sound, setSound, still, setStill, again, hush, verdict, hint, mouth],
  )
}

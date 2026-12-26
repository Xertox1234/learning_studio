// What the talking tutor says in a lesson, as the API sends it (voice_as_json in
// apps/blog/lesson_voices.py), and what a line is doing at a moment in it. No React
// and no sound here, so the timing can be tested on its own.

/** The part of a card a stretch of a line lights up. Always the whole part, never one answer. */
export type VoiceTarget = 'answers' | 'gap' | 'code' | 'page'

export interface VoiceMark {
  target: VoiceTarget
  /** Which characters of the text, end not included. */
  start: number
  end: number
}

export interface VoiceLine {
  when: 'opens' | 'right' | 'wrong' | 'hint'
  text: string
  marks: VoiceMark[]
  audio: string
  /** When each character of the text starts, in seconds. */
  starts: number[]
  duration: number
  /** How open and how round the mouth is, 0 to 100 each, in turn, MOUTH_FPS times a second. */
  mouth: number[]
}

export interface LessonVoice {
  /** `card` is the id of the card's first block. */
  lines: (VoiceLine & { card: string })[]
  /** Said in every lesson: after a wrong answer, and with a hint. */
  shared: VoiceLine[]
}

/** As lesson_voices.MOUTH_FPS. */
export const MOUTH_FPS = 30
/** A mouth looks in time when it moves slightly before the sound. */
const MOUTH_LEAD = 0.05
/** A short word still lights its part long enough to be found. */
export const LIT_SECONDS = 1.2

/** Which of the line's marks is lit at `time`, or null. */
export function litMark(line: Pick<VoiceLine, 'marks' | 'starts' | 'duration'>, time: number): number | null {
  let lit: number | null = null
  line.marks.forEach((mark, i) => {
    const from = line.starts[mark.start] ?? 0
    const to = Math.max(line.starts[mark.end] ?? line.duration, from + LIT_SECONDS)
    // Marks come in the order they are said, so a later one takes over.
    if (from <= time && time < to) lit = i
  })
  return lit
}

/** How open and how round the mouth is at `time`, 0 to 1 each. */
export function mouthAt(mouth: readonly number[], time: number): [number, number] {
  const last = mouth.length / 2 - 1
  if (last < 0) return [0, 0]
  const at = Math.min(last, Math.max(0, (time + MOUTH_LEAD) * MOUTH_FPS))
  const from = Math.floor(at)
  const to = Math.min(last, from + 1)
  const mix = (offset: number): number => {
    const start = mouth[from * 2 + offset]
    return (start + (mouth[to * 2 + offset] - start) * (at - from)) / 100
  }
  return [mix(0), mix(1)]
}

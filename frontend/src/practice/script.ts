import type { AnyGesture } from '@/components/tutor/characters'
import type { Expression } from '@/components/tutor/faces'

// A practice session's script. It is written in content/practice/ (see its README) and checked by
// apps/blog/practice_sessions.py, which is the only check: what arrives here is trusted to be right.

export type Who = 'alto' | 'orb' | 'shard' | 'joe'

/** A line as it is played: its words, and how they are said. */
export interface Line {
  /** `*Stars*` mark the bright words. */
  say: string
  mood?: Expression
  gesture?: AnyGesture
  /** Only when it isn't the part's own character. */
  who?: Who
  /** The recording's full address. */
  audio: string
  /** Seconds. */
  duration: number
  /** How open and how round the mouth is, 0 to 100 each, in turn, 30 times a second. */
  mouth: readonly number[]
}

export type Effect =
  | { code: string[] }
  | { type: number; text: string }
  | LinkEffect
  | { draw: string }
  | { sway: true }
  | { light: 'down' | 'up' }

/** Light from a line, or a piece of it, to these words on the page. */
export interface LinkEffect {
  link: number
  to: string
  piece?: string
}

/** Runs together; the next step waits for both. */
export interface Step {
  line?: Line
  does?: Effect[]
}

/** A line of the code, and the new piece in it. */
export type Fresh = [number, string]

interface PartBase {
  start: string[]
  before: Step[]
  ask: Line
  after: Step[]
}

export interface PutPart extends PartBase {
  who: 'alto'
  kind: 'put'
  /** Line and character: where the gap is. */
  at: [number, number]
  pieces: { code: string; reply: Line; to: string }[]
  right: number
  again: Line
}

export interface CallPart extends PartBase {
  who: 'orb'
  kind: 'call'
  run: string[]
  fresh: Fresh
  /** `made`, on each wrong page: the whole code that would have made it. */
  pages: { code: string; label: string; made?: { by: string[]; fresh: Fresh; reply: Line } }[]
  right: number
  go: Line
  knew: Line
  found: Line
  to: string
}

export interface FindPart extends PartBase {
  who: 'shard'
  kind: 'find'
  /** A line, and which tag on it. */
  right: [number, number]
  found: Line
  fixed: string[]
  /** Every other tag: a line, which tag, and the words on the page it lights up. */
  wrong: { at: [number, number, string][]; reply: Line }[]
}

export interface MatchPart extends PartBase {
  who: 'joe'
  kind: 'match'
  wanted: string[]
  /** By line of `wanted`: said when it is the first one out of place. */
  misplaced: Record<string, Line>
  right: Line
}

export type Part = PutPart | CallPart | FindPart | MatchPart

export interface Look {
  sky: [string, string, string]
  sill: [string, string]
  shape: { picture: string; glow: string } | { path: string; fill: string; glow: string }
  frame: 'wood' | 'none'
  page: string
}

export interface Session {
  format: 1
  title: string
  intro: string
  look: Look
  parts: Part[]
  end: { all: Line; some: Line }
  /** The address of each picture, by the name the code gives it. */
  pictures: Record<string, string>
}

/** The code once this effect has happened. */
export function codeWith(code: readonly string[], effect: Effect): string[] {
  if ('code' in effect) return [...effect.code]
  const next = [...code]
  if ('type' in effect) next[effect.type] = effect.text
  return next
}

/** The code once these steps have been played. `code_after` in practice_sessions.py is the same. */
export function codeAfter(start: readonly string[], steps: readonly Step[]): string[] {
  return steps.flatMap((step) => step.does ?? []).reduce(codeWith, [...start])
}

/** Every line of a part that can be said, so its recordings can be fetched ahead. */
export function linesOf(part: Part): Line[] {
  const steps = (all: Step[]): Line[] => all.flatMap((step) => (step.line ? [step.line] : []))
  const own = (): Line[] => {
    switch (part.kind) {
      case 'put':
        return [...part.pieces.map((piece) => piece.reply), part.again]
      case 'call':
        return [part.go, part.knew, part.found, ...part.pages.flatMap((page) => (page.made ? [page.made.reply] : []))]
      case 'find':
        return [...part.wrong.map((wrong) => wrong.reply), part.found]
      case 'match':
        return [...Object.values(part.misplaced), part.right]
    }
  }
  return [...steps(part.before), part.ask, ...own(), ...steps(part.after)]
}

import { type AnyGesture, type Character, CHARACTER_SPECS, DEFAULT_CHARACTER } from './characters'
import type { Expression } from './faces'

// What the tutor robot shows for each moment in an exercise. No React and no
// three.js here, so the rules can be tested on their own.

export type TutorCue = 'greet' | 'rest' | 'correct' | 'incorrect'

export interface TutorMood {
  expression: Expression
  /** Played once when the cue starts. */
  gesture?: AnyGesture
}

const MOODS: Record<TutorCue, TutorMood> = {
  greet: { expression: 'happy', gesture: 'wave' },
  rest: { expression: 'neutral' },
  correct: { expression: 'success', gesture: 'happy_hop' },
  // Curious, not disappointed: a wrong answer is a normal step.
  incorrect: { expression: 'thinking', gesture: 'think' },
}

export function moodFor(cue: TutorCue, character: Character = DEFAULT_CHARACTER): TutorMood {
  const { celebration } = CHARACTER_SPECS[character]
  if (cue === 'correct' && celebration) return { ...MOODS.correct, gesture: celebration }
  return MOODS[cue]
}

export interface TutorState {
  cue: TutorCue
  /** Goes up each time the cue changes, so the same gesture can play again. */
  turn: number
}

export const FIRST_TUTOR_STATE: TutorState = { cue: 'greet', turn: 0 }

/**
 * The state after `cue` is reported. The greeting stays until there is a
 * verdict to react to, so the first card does not cut the wave short.
 */
export function nextTutorState(state: TutorState, cue: TutorCue): TutorState {
  if (cue === state.cue) return state
  if (state.cue === 'greet' && cue === 'rest') return state
  return { cue, turn: state.turn + 1 }
}

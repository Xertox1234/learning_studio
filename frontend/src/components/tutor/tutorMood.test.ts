import { describe, expect, it } from 'vitest'
import { GESTURES } from './avatarMachine'
import { CHARACTER_SPECS, CHARACTERS } from './characters'
import { EXPRESSIONS } from './faces'
import { FIRST_TUTOR_STATE, moodFor, nextTutorState, type TutorCue } from './tutorMood'

const CUES: TutorCue[] = ['greet', 'rest', 'correct', 'incorrect']

describe('tutor mood', () => {
  it('uses only faces and gestures the robot has', () => {
    for (const cue of CUES) {
      const mood = moodFor(cue)
      expect(EXPRESSIONS).toContain(mood.expression)
      if (mood.gesture) expect(GESTURES).toContain(mood.gesture)
    }
  })

  it('celebrates a right answer and stays calm on a wrong one', () => {
    expect(moodFor('correct')).toEqual({ expression: 'success', gesture: 'happy_hop' })
    expect(moodFor('incorrect').expression).toBe('thinking')
  })

  it('lets Joe cheer a right answer, and changes nothing else', () => {
    expect(moodFor('correct', 'joe')).toEqual({ expression: 'success', gesture: 'cheer' })
    for (const character of CHARACTERS) {
      for (const cue of CUES) {
        if (character === 'joe' && cue === 'correct') continue
        expect(moodFor(cue, character)).toEqual(moodFor(cue))
      }
    }
  })

  it('celebrates only with a gesture the character has a clip for', () => {
    for (const character of CHARACTERS) {
      const { celebration, gestures } = CHARACTER_SPECS[character]
      if (celebration) expect(gestures).toContain(celebration)
    }
  })
})

describe('tutor state', () => {
  it('starts with a greeting that a resting card does not interrupt', () => {
    expect(FIRST_TUTOR_STATE.cue).toBe('greet')
    expect(nextTutorState(FIRST_TUTOR_STATE, 'rest')).toBe(FIRST_TUTOR_STATE)
  })

  it('takes a new turn when the cue changes, and none when it repeats', () => {
    const correct = nextTutorState(FIRST_TUTOR_STATE, 'correct')
    expect(correct).toEqual({ cue: 'correct', turn: 1 })
    expect(nextTutorState(correct, 'correct')).toBe(correct)
    expect(nextTutorState(correct, 'rest')).toEqual({ cue: 'rest', turn: 2 })
  })
})

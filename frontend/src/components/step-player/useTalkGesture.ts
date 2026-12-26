import { useState } from 'react'
import type { GestureRequest } from '../tutor'
import type { VoiceLine } from './lessonVoice'

/** Kept apart from the ids of the other gestures (StepTutor.tsx), so none is taken for a repeat of another. */
const TALK_GESTURE_IDS = 200_000

/**
 * What the talking tutor does with his body while he explains: a nod as a line
 * starts, and once a line he points at the card, when a part of it lights up.
 * `line`: what he is explaining now, or null. `moment` changes with every cue
 * and chat reply, whose own gesture then comes first. `greeting`: he is waving,
 * so the first line gets no nod.
 */
export function useTalkGesture(
  line: VoiceLine | null,
  pointing: boolean,
  { moment, greeting }: { moment: string; greeting: boolean },
): GestureRequest | undefined {
  const [seen, setSeen] = useState<{ line: VoiceLine | null; pointed: boolean }>({ line: null, pointed: false })
  const [last, setLast] = useState<{ gesture: GestureRequest; moment: string } | null>(null)
  const [points, setPoints] = useState(0)

  const begins = line !== null && line !== seen.line
  const pointsNow = line !== null && pointing && (begins || !seen.pointed)
  if (line !== seen.line || pointsNow) {
    setSeen({ line, pointed: pointsNow })
    const id = (last?.gesture.id ?? TALK_GESTURE_IDS) + 1
    if (pointsNow) {
      // His body faces the card both ways; taking turns keeps him from repeating himself.
      setLast({ gesture: { name: points % 2 === 0 ? 'point' : 'turn_point_up', id }, moment })
      setPoints(points + 1)
    } else if (begins && !(greeting && last === null)) {
      setLast({ gesture: { name: 'nod', id }, moment })
    }
  }
  return last?.moment === moment ? last.gesture : undefined
}

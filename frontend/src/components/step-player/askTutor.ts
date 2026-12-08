import { apiRequest } from '../../utils/api'
import { isGesture, type Gesture } from '../tutor/avatarMachine'
import { isExpression, type Expression } from '../tutor/faces'

/** Where the learner is: the lesson page and the card (a block id, or '' for none). */
export interface TutorTarget {
  pageId: number
  cardKey: string
  /** A question here takes points off the card: a quiz or puzzle in an unfinished lesson. */
  costsPoints?: boolean | null
  /** The learner has no AI: the trial is over and there is no subscription. The server still checks. */
  locked?: boolean
}

// The rules live on the server, in apps/api/services/lesson_points.py.
export const CARD_POINTS = 10
export const TUTOR_COST = 2
export const CARD_FLOOR = 4

export type TutorAnswer =
  | {
      ok: true
      say: string
      expression: Expression
      gesture?: Gesture
      remaining: number | null
      /** What the card is worth after this question, or null where it cost nothing. */
      cardPoints: number | null
    }
  /** `remaining` is set when the failed message still counted toward today's limit. */
  | {
      ok: false
      error: string
      remaining: number | null
      /** The server refused: this learner has no AI (403). The chat locks itself. */
      locked?: true
    }

const FALLBACK = "The tutor can't answer right now. Try again in a moment."

/** Ask the tutor about the card. Never throws: a failure comes back as words to show. */
export async function askTutor(target: TutorTarget, message: string): Promise<TutorAnswer> {
  try {
    const response = await apiRequest('/api/v1/tutor/', {
      method: 'POST',
      body: JSON.stringify({ page_id: target.pageId, card_key: target.cardKey, message }),
    })
    const body: unknown = await response.json().catch(() => null)
    const data = (body && typeof body === 'object' ? body : {}) as Record<string, unknown>
    const remaining = typeof data.remaining === 'number' ? data.remaining : null
    if (!response.ok) {
      // The server words 429 (daily limit) and 503 itself; a rate-limit page does not.
      const error = typeof data.error === 'string' ? data.error : ''
      // 403 with words of its own is the AI gate (apps/users/access.py).
      if (error && response.status === 403) return { ok: false, error, remaining, locked: true }
      if (error) return { ok: false, error, remaining }
      if (response.status === 401) return { ok: false, error: 'Please log in to ask the tutor.', remaining: null }
      if (response.status === 429) {
        return { ok: false, error: 'That was a lot of questions. Wait a minute and try again.', remaining: null }
      }
      return { ok: false, error: FALLBACK, remaining: null }
    }
    if (typeof data.say !== 'string' || !data.say) return { ok: false, error: FALLBACK, remaining: null }
    return {
      ok: true,
      say: data.say,
      expression: isExpression(data.emotion) ? data.emotion : 'neutral',
      gesture: isGesture(data.gesture) ? data.gesture : undefined,
      remaining,
      cardPoints: typeof data.card_points === 'number' ? data.card_points : null,
    }
  } catch {
    return { ok: false, error: FALLBACK, remaining: null }
  }
}

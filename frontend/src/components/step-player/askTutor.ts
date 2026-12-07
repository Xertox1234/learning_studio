import { apiRequest } from '../../utils/api'
import { isGesture, type Gesture } from '../tutor/avatarMachine'
import { isExpression, type Expression } from '../tutor/faces'

/** Where the learner is: the lesson page and the card (a block id, or '' for none). */
export interface TutorTarget {
  pageId: number
  cardKey: string
}

export type TutorAnswer =
  | { ok: true; say: string; expression: Expression; gesture?: Gesture; remaining: number | null }
  | { ok: false; error: string }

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
    if (!response.ok) {
      // The server words 429 (daily limit) and 503 itself; a rate-limit page does not.
      const error = typeof data.error === 'string' ? data.error : ''
      if (error) return { ok: false, error }
      if (response.status === 401) return { ok: false, error: 'Please log in to ask the tutor.' }
      if (response.status === 429) {
        return { ok: false, error: 'That was a lot of questions. Wait a minute and try again.' }
      }
      return { ok: false, error: FALLBACK }
    }
    if (typeof data.say !== 'string' || !data.say) return { ok: false, error: FALLBACK }
    return {
      ok: true,
      say: data.say,
      expression: isExpression(data.emotion) ? data.emotion : 'neutral',
      gesture: isGesture(data.gesture) ? data.gesture : undefined,
      remaining: typeof data.remaining === 'number' ? data.remaining : null,
    }
  } catch {
    return { ok: false, error: FALLBACK }
  }
}

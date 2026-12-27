import { api } from '../../utils/api'

export interface FirstTry {
  cardKey: string
  correct: boolean
  /** A hint had been used by then. The server adds what it knows of the tutor's help. */
  hinted: boolean
}

/** Waits before trying a failed save again. */
export const RETRY_MS = [2_000, 15_000, 60_000]

/** The server understood and said no, so asking again would not help. */
function refused(error: unknown): boolean {
  const status = (error as { response?: { status?: number } } | null)?.response?.status
  return status !== undefined && status >= 400 && status < 500 && status !== 429
}

/**
 * Save how the learner's first try at a card went. Never shown and never holds
 * the lesson up. A failed save is tried again: if it were lost, the learner's
 * answer on a later visit would be kept as their first.
 */
export function recordFirstTry(courseSlug: string, lessonSlug: string, first: FirstTry): void {
  const send = (attempt: number): void => {
    api
      .post(`/learning/courses/${courseSlug}/lessons/${lessonSlug}/answers/`, {
        card_key: first.cardKey,
        correct: first.correct,
        hinted: first.hinted,
      })
      .catch((error: unknown) => {
        const wait = RETRY_MS[attempt]
        if (wait !== undefined && !refused(error)) window.setTimeout(() => send(attempt + 1), wait)
      })
  }
  send(0)
}

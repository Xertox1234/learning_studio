import { api } from '../../utils/api'
import type { HintLevel } from './hints'

/** Where a puzzle lives, so a hint on it can be recorded. */
export interface HintTarget {
  /** The Wagtail page: the lesson or exercise page. */
  pageId: number
  /** The lesson block's id, "step-<n>" for a step exercise, or "" for a single exercise. */
  puzzleKey: string
}

/**
 * Record a hint quietly. Fire-and-forget: a failure is never shown and never
 * holds the hint back.
 */
export function recordHint(target: HintTarget, level: HintLevel): void {
  api
    .post('/puzzle-hints/', { page_id: target.pageId, puzzle_key: target.puzzleKey, level })
    .catch(() => {})
}

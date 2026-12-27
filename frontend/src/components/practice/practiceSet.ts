import type { LessonBlock } from '../step-player/lessonCards'

/** A question of a set: a lesson block with the skill it asks about. */
export type PracticeCard = LessonBlock & { id: string; skill: string }

/** The answer of `GET /learning/practice/`. Nothing is due when `cards` is empty. */
export interface PracticeSet {
  set_id: string
  course: { id: number; slug: string; title: string; is_free: boolean } | null
  skills: { slug: string; name: string }[]
  cards: PracticeCard[]
}

export const PRACTICE_URL = '/learning/practice/'

/** Where practice for one course is asked for and shown. */
export const practiceHref = (courseSlug: string) => `/practice?course=${encodeURIComponent(courseSlug)}`

/** The skills with every first try good, and those with a miss, by name. */
export function skillResults(
  set: PracticeSet,
  good: Record<string, boolean>,
): { well: string[]; again: string[] } {
  const results = { well: [] as string[], again: [] as string[] }
  for (const { slug, name } of set.skills) {
    const tries = set.cards.filter((card) => card.skill === slug).map((card) => good[card.id])
    if (tries.includes(false)) results.again.push(name)
    else if (tries.includes(true)) results.well.push(name)
  }
  return results
}

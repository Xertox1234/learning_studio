import { useCallback, useEffect, useMemo, useRef } from 'react'
import axios from 'axios'
import { useAuth } from '../../contexts/AuthContext'

/** The tour's parts, in the order they come (UserProfile.TOUR_PARTS has the same). Each shows once. */
export const TOUR_PARTS = ['opening', 'question', 'puzzle'] as const
export type TourPart = (typeof TOUR_PARTS)[number]

interface AuthSlice {
  user: { lesson_tour_seen?: unknown } | null
  updateUser?: (fields: { lesson_tour_seen: TourPart[] }) => void
}

/**
 * Which parts of the lesson tour this learner has seen, kept on their account.
 *
 * `seen` is null, meaning no tour, when nobody is signed in or the account
 * does not say. A save that fails is silent: the change stays for this visit.
 */
export function useLessonTour(): {
  seen: TourPart[] | null
  markSeen: (parts: TourPart[]) => void
  restart: () => void
} {
  const { user, updateUser } = useAuth() as AuthSlice
  const stored = user?.lesson_tour_seen
  const seen = useMemo(
    () => (Array.isArray(stored) ? TOUR_PARTS.filter((part) => stored.includes(part)) : null),
    [stored],
  )

  // The server replaces its list, so a second call must know of the first
  // before the page has drawn again.
  const latest = useRef(seen)
  useEffect(() => {
    latest.current = seen
  }, [seen])

  const save = useCallback(
    (next: TourPart[]) => {
      latest.current = next
      updateUser?.({ lesson_tour_seen: next })
      axios.patch('/auth/lesson-tour/', { seen: next }).catch(() => {})
    },
    [updateUser],
  )

  const markSeen = useCallback(
    (parts: TourPart[]) => {
      const had = latest.current
      if (had === null || parts.every((part) => had.includes(part))) return
      save(TOUR_PARTS.filter((part) => had.includes(part) || parts.includes(part)))
    },
    [save],
  )

  const restart = useCallback(() => {
    if (latest.current !== null) save([])
  }, [save])

  return { seen, markSeen, restart }
}

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { LessonCard } from './lessonCards'
import {
  clearGuestPosition,
  createAccountSaver,
  fetchAccountPosition,
  positionAt,
  readGuestPosition,
  resumeIndex,
  saveGuestPosition,
  type AccountSaver,
  type SavedPosition,
} from './lessonPosition'

interface Options {
  lesson: { id: number; slug: string } | null
  courseSlug: string
  cards: readonly LessonCard[]
  isAuthenticated: boolean
  /** True until the app knows whether the learner is signed in. */
  authLoading: boolean
}

export interface LessonPosition {
  /** False until the starting card is known; render the step player only then. */
  ready: boolean
  initialIndex: number
  onIndexChange: (index: number) => void
  /**
   * Forget the position: a finished lesson opens at its start. For a signed-in
   * learner call it once the lesson is recorded as complete, so a failed
   * completion keeps their place.
   */
  onFinished: () => void
  /** Whether the card the learner is on has been stored; never on the first card, which is not saved. */
  saved: boolean
}

function storageWorks(): boolean {
  try {
    const probe = '__lessonPositionProbe'
    window.localStorage.setItem(probe, '1')
    window.localStorage.removeItem(probe)
    return true
  } catch {
    return false
  }
}

function further(a: SavedPosition | null, b: SavedPosition | null): SavedPosition | null {
  if (!a) return b
  if (!b) return a
  return b.card_index > a.card_index ? b : a
}

/**
 * Where the lesson's step player opens, and saving the card the learner
 * reaches: on the server when signed in, in local storage for a guest.
 */
export function useLessonPosition({ lesson, courseSlug, cards, isAuthenticated, authLoading }: Options): LessonPosition {
  // Which lesson, as whom: the starting card is worked out again when either changes.
  const scope = lesson && !authLoading ? `${lesson.id}:${isAuthenticated ? 'account' : 'guest'}` : null
  // `cards` comes from the lesson, so it changes only when the lesson does.

  // A guest's start is in this browser, so it is known at once.
  const guestStart = useMemo(
    () => (scope && lesson && !isAuthenticated ? resumeIndex(cards, readGuestPosition(lesson.id)) : null),
    [scope, lesson, cards, isAuthenticated],
  )
  const [lastSave, setLastSave] = useState<{ scope: string | null; ok: boolean } | null>(null)
  // A signed-in learner's comes from the server.
  const [accountStart, setAccountStart] = useState<{ scope: string; index: number } | null>(null)
  // Whether the account may hold a place for this lesson, so going back to the start knows to delete it.
  const accountStored = useRef(false)
  useEffect(() => {
    if (!scope || !lesson || !isAuthenticated) return
    // A guest position not yet moved to the account still counts: the further one wins.
    const guest = readGuestPosition(lesson.id)
    let current = true
    let unread = false
    fetchAccountPosition(courseSlug, lesson.slug)
      .catch(() => {
        // The server could not be reached, so do not promise that progress is saved.
        if (current) setLastSave({ scope, ok: false })
        unread = true
        return null
      })
      .then((account) => {
        // A place that could not be read may still be there.
        if (current) accountStored.current = unread || account !== null
        if (current) setAccountStart({ scope, index: resumeIndex(cards, further(account, guest)) })
      })
    return () => {
      current = false
    }
  }, [scope, lesson, cards, courseSlug, isAuthenticated])

  // The card the learner is on, once they have moved past the one they opened at.
  const [place, setPlace] = useState<{ scope: string | null; index: number } | null>(null)

  // Saved until a save fails; a guest whose browser will not store anything never is.
  const canStore = useMemo(() => isAuthenticated || storageWorks(), [isAuthenticated])
  const storeOk = lastSave && lastSave.scope === scope ? lastSave.ok : canStore

  const saver = useMemo<AccountSaver | null>(
    () =>
      lesson && isAuthenticated
        ? createAccountSaver(courseSlug, lesson.slug, (ok) => setLastSave({ scope, ok }))
        : null,
    [scope, lesson, courseSlug, isAuthenticated],
  )

  const onIndexChange = useCallback(
    (index: number) => {
      if (!lesson || index >= cards.length) return
      setPlace({ scope, index })
      // The first card is the start: there is nothing to come back to, so nothing is
      // saved, and a place stored earlier (say, a card since removed) is forgotten.
      if (index === 0) {
        // Only a place known to be on the account is deleted, so a fresh start sends nothing.
        if (saver && accountStored.current) saver.clear()
        accountStored.current = false
        clearGuestPosition(lesson.id)
        return
      }
      const position = positionAt(cards, index)
      if (saver) accountStored.current = true
      if (saver) saver.save(position)
      else setLastSave({ scope, ok: saveGuestPosition(lesson.id, position) })
    },
    [scope, lesson, cards, saver],
  )

  const onFinished = useCallback(() => {
    if (!lesson) return
    saver?.clear()
    accountStored.current = false
    clearGuestPosition(lesson.id)
  }, [lesson, saver])

  const start = guestStart ?? (accountStart && accountStart.scope === scope ? accountStart.index : null)
  const ready = scope !== null && start !== null
  const at = place && place.scope === scope ? place.index : (start ?? 0)
  // On the first card nothing is stored, so leaving loses nothing either way.
  const saved = storeOk && at > 0
  return { ready, initialIndex: start ?? 0, onIndexChange, onFinished, saved }
}

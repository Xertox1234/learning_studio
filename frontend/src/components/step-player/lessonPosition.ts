// Where a learner left a lesson's step player, so the lesson can open there again.
//
// Signed-in learners keep it on the server (it follows them across devices);
// guests keep it in this browser's local storage, and those positions move to
// the account when they sign in. Finishing a lesson forgets its position: a
// finished lesson opens at its first card.

import { api } from '../../utils/api'
import { refreshAccessToken } from '../../forum/services/authService'
import type { LessonCard } from './lessonCards'

export interface SavedPosition {
  card_index: number
  /** The StreamField id of the card's first block, or "" when it has none. */
  card_key: string
}

const STORAGE_KEY = 'lessonPositions'
/** The server refuses larger indexes; a lesson never has this many cards. */
const MAX_CARD_INDEX = 999

/** A card's stable identity: the id of its first block, which survives reordering. */
export function cardKey(card: LessonCard | undefined): string {
  if (!card) return ''
  const block = card.kind === 'reading' ? card.blocks[0] : card.block
  return block?.id ?? ''
}

/**
 * The card to open the lesson at.
 *
 * The saved card is found by its key, wherever it now sits. If the lesson no
 * longer has that card, the learner starts over at the first one. A position
 * saved without a key falls back to its index, clamped to the lesson's cards.
 */
export function resumeIndex(cards: readonly LessonCard[], saved: SavedPosition | null): number {
  if (!saved || cards.length === 0) return 0
  if (saved.card_key) {
    const found = cards.findIndex((card) => cardKey(card) === saved.card_key)
    return found === -1 ? 0 : found
  }
  return Math.min(Math.max(0, Math.trunc(saved.card_index)), cards.length - 1)
}

export function positionAt(cards: readonly LessonCard[], index: number): SavedPosition {
  return { card_index: Math.min(index, MAX_CARD_INDEX), card_key: cardKey(cards[index]) }
}

// ---- Guests: local storage, keyed by the lesson page's id ----

type GuestPositions = Record<string, SavedPosition>

function isPosition(value: unknown): value is SavedPosition {
  if (!value || typeof value !== 'object') return false
  const { card_index: index, card_key: key } = value as Record<string, unknown>
  return typeof index === 'number' && Number.isInteger(index) && index >= 0 && typeof key === 'string'
}

/** What the server accepts: a lesson page id, an index in range and a short key. */
function isStorable(id: string, value: unknown): value is SavedPosition {
  return (
    /^[1-9][0-9]{0,9}$/.test(id) &&
    isPosition(value) &&
    value.card_index <= MAX_CARD_INDEX &&
    value.card_key.length <= 64
  )
}

/** Every guest position in this browser; empty if storage is unreadable. */
export function readGuestPositions(): GuestPositions {
  try {
    const parsed: unknown = JSON.parse(window.localStorage.getItem(STORAGE_KEY) ?? '{}')
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {}
    return Object.fromEntries(Object.entries(parsed).filter(([id, value]) => isStorable(id, value)))
  } catch {
    return {}
  }
}

/** Write the guest positions; false if the browser would not store them. */
function writeGuestPositions(positions: GuestPositions): boolean {
  try {
    if (Object.keys(positions).length === 0) window.localStorage.removeItem(STORAGE_KEY)
    else window.localStorage.setItem(STORAGE_KEY, JSON.stringify(positions))
    return true
  } catch {
    return false
  }
}

export function readGuestPosition(lessonId: number): SavedPosition | null {
  return readGuestPositions()[String(lessonId)] ?? null
}

export function saveGuestPosition(lessonId: number, position: SavedPosition): boolean {
  return writeGuestPositions({ ...readGuestPositions(), [String(lessonId)]: position })
}

export function clearGuestPosition(lessonId: number): boolean {
  const positions = readGuestPositions()
  delete positions[String(lessonId)]
  return writeGuestPositions(positions)
}

// ---- Signed-in learners: the server ----

function isUnauthorized(error: unknown): boolean {
  if (!(error instanceof Error)) return false
  const status = (error as Error & { response?: { status?: number } }).response?.status
  return status === 401 || /status: 401\b/.test(error.message)
}

/**
 * The `api` client does not renew an expired access token (it lasts 15
 * minutes), so a long lesson would stop saving. On a 401, renew the session
 * once and try again.
 */
async function withRenewal<T>(request: () => Promise<T>): Promise<T> {
  try {
    return await request()
  } catch (error) {
    if (isUnauthorized(error) && (await refreshAccessToken())) return request()
    throw error
  }
}

function positionUrl(courseSlug: string, lessonSlug: string): string {
  return `/learning/courses/${courseSlug}/lessons/${lessonSlug}/position/`
}

export async function fetchAccountPosition(courseSlug: string, lessonSlug: string): Promise<SavedPosition | null> {
  const response = await withRenewal(() => api.get(positionUrl(courseSlug, lessonSlug)))
  const data: unknown = response.data
  return isPosition(data) ? data : null
}

export interface AccountSaver {
  /** Record the card the learner is on. */
  save: (position: SavedPosition) => void
  /** Forget the position (the lesson was finished). */
  clear: () => void
}

/**
 * Sends a lesson's position to the server one request at a time, so a slow
 * request can never land after a newer one (a late save after the lesson was
 * finished would bring the old card back). Anything that arrives while a
 * request is in flight is folded into one: only the latest is sent.
 * `onResult` hears whether the newest change reached the server.
 */
export function createAccountSaver(
  courseSlug: string,
  lessonSlug: string,
  onResult: (saved: boolean) => void,
): AccountSaver {
  const url = positionUrl(courseSlug, lessonSlug)
  type Change = SavedPosition | 'clear'
  let sending = false
  let queued: Change | null = null

  const send = (change: Change): void => {
    sending = true
    const request = withRenewal(() => (change === 'clear' ? api.delete(url) : api.put(url, change)))
    request
      .then(
        () => queued === null && onResult(true),
        () => queued === null && onResult(false),
      )
      .finally(() => {
        sending = false
        const next = queued
        queued = null
        if (next) send(next)
      })
  }
  const push = (change: Change): void => {
    if (sending) queued = change
    else send(change)
  }

  return { save: (position) => push(position), clear: () => push('clear') }
}

/**
 * Move this browser's guest positions to the signed-in account. The server
 * keeps whichever card is further along, and skips lessons the account has
 * finished. Local copies are dropped only once the server has answered.
 */
export async function moveGuestPositionsToAccount(): Promise<void> {
  const positions = readGuestPositions()
  // The server takes 200 at a time; any others move at the next sign-in.
  const ids = Object.keys(positions).slice(0, 200)
  if (ids.length === 0) return
  await withRenewal(() =>
    api.post('/learning/lesson-positions/import/', {
      positions: ids.map((id) => ({ lesson: Number(id), ...positions[id] })),
    }),
  )
  // Keep anything saved locally since the request went out.
  const now = readGuestPositions()
  for (const id of ids) if (now[id]?.card_index === positions[id]?.card_index) delete now[id]
  writeGuestPositions(now)
}

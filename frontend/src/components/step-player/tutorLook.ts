import type { Look } from '../tutor'

/** Where each part of a card is. The same parts light up in tutor-column.css. */
const PARTS = {
  answers: '.sp-options, .pz-bank',
  gap: '.pz-slot, .pz-field',
  hinted: '.pz-hinted',
  code: '.pz-code',
  page: '.pz-linked-page, .pz-preview',
} as const

/** What is lit on the card; `hinted` is the one gap a hint is about. */
export type Lit = keyof typeof PARTS

/** How long he goes on watching a pointer that has stopped. */
const WATCH_MS = 2000

/**
 * What the tutor looks at: the part that is lit; while he talks of nothing in
 * particular, the learner; otherwise what the learner is doing, or a film that plays. `inPlayer`: any
 * element in the player.
 */
export function tutorLook(inPlayer: Element): {
  look: Look
  /** What he is doing now. */
  notice: (lit: Lit | null, talking: boolean) => void
  /** Follows the pointer until the returned function is called. */
  watch: () => () => void
} {
  let lit: Lit | null = null
  let talking = false
  let pointer: { x: number; y: number; at: number } | null = null
  const middle = (element: Element): { x: number; y: number } => {
    const box = element.getBoundingClientRect()
    return { x: box.left + box.width / 2, y: box.top + box.height / 2 }
  }
  return {
    look() {
      const player = inPlayer.closest('.sp-player')
      const part = lit && player?.querySelector(PARTS[lit])
      if (part) return middle(part)
      if (talking) return null
      const field = document.activeElement
      if (field?.matches('.pz-field') && player?.contains(field)) return middle(field)
      if (pointer && performance.now() - pointer.at < WATCH_MS) return { x: pointer.x, y: pointer.y }
      const film = player?.querySelector('video')
      if (film && !film.paused) return middle(film)
      return null
    },
    notice(part, isTalking) {
      lit = part
      talking = isTalking
    },
    watch() {
      const onMove = (event: PointerEvent): void => {
        pointer = { x: event.clientX, y: event.clientY, at: performance.now() }
      }
      window.addEventListener('pointermove', onMove, { passive: true })
      return () => window.removeEventListener('pointermove', onMove)
    },
  }
}

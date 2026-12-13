import { type RefObject, useLayoutEffect, useRef } from 'react'

// A layout change that CSS cannot animate (another max-width, margin or grid
// place) would make everything it moves jump. This slides each thing from where
// it stood to where it now stands instead: its old place is measured before the
// change, and afterwards it starts there, by a transform, and eases home.

/** What glides, in the order tried: the first selector an element matches gives its time. */
export interface GlidePart {
  selector: string
  /** Milliseconds. The part the eye follows takes longest, so it arrives last. */
  duration: number
}

const EASING = 'cubic-bezier(0.16, 1, 0.3, 1)'
/** Nearer than this to its new place, in pixels, a part is left alone. */
const TOO_NEAR = 1
/**
 * A measure older than this, in milliseconds, belongs to a change that moved
 * nothing; a later move with no measure of its own must not start from it.
 */
const STALE_AFTER = 500

function reducedMotion(): boolean {
  return typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches
}

/**
 * Returns `capture`. Call it just before the state change that moves things,
 * and when `moved` next changes, the `parts` inside `root` glide to their new
 * places. A change made half-way through a glide starts from where each part
 * is at that moment. Under reduced motion nothing glides.
 */
export function useGlide(root: RefObject<HTMLElement | null>, parts: readonly GlidePart[], moved: unknown): () => void {
  const from = useRef<{ places: Map<Element, DOMRect>; at: number } | null>(null)
  const running = useRef<Animation[]>([])
  const partsRef = useRef(parts)
  useLayoutEffect(() => {
    partsRef.current = parts
  })

  const capture = (): void => {
    const element = root.current
    from.current = null
    if (!element || reducedMotion()) return
    const selector = partsRef.current.map((part) => part.selector).join(', ')
    // Measured with any glide still running, so a second change carries on from mid-way.
    from.current = {
      places: new Map(Array.from(element.querySelectorAll(selector), (part) => [part, part.getBoundingClientRect()])),
      at: performance.now(),
    }
  }

  useLayoutEffect(() => {
    const before = from.current
    from.current = null
    if (!before || performance.now() - before.at > STALE_AFTER) return
    for (const animation of running.current) animation.cancel()
    running.current = []
    for (const [element, was] of before.places) {
      if (!element.isConnected || typeof element.animate !== 'function') continue
      const now = element.getBoundingClientRect()
      const x = was.left - now.left
      const y = was.top - now.top
      if (Math.abs(x) < TOO_NEAR && Math.abs(y) < TOO_NEAR) continue
      const part = partsRef.current.find(({ selector }) => element.matches(selector))
      if (!part) continue
      const animation = element.animate([{ transform: `translate(${x}px, ${y}px)` }, { transform: 'none' }], {
        duration: part.duration,
        easing: EASING,
      })
      running.current.push(animation)
    }
  }, [moved])

  useLayoutEffect(
    () => () => {
      for (const animation of running.current) animation.cancel()
    },
    [],
  )

  return capture
}

/** How long the tutor takes to cross to its new place, and what moves out of its way. */
export const TUTOR_GLIDE: readonly GlidePart[] = [
  // The robot and its chat button move as one. Never the slot they stand in: a
  // transform there would make it the open chat's containing block.
  { selector: '.sp-tutor-stand, .sp-tutor-ask', duration: 460 },
  // The rest gets there first, in the time the footer itself takes to rise.
  { selector: '.sp-card, .sp-footer-inner > :not(.sp-tutor-slot)', duration: 320 },
]

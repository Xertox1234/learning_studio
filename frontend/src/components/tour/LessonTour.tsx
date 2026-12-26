import { useEffect, useId, useLayoutEffect, useRef, useState, type RefObject } from 'react'
import { createPortal } from 'react-dom'
import { useModalFocus } from '../../forum/hooks/useModalFocus'
import type { TutorMode } from '../step-player/tutorMode'
import { GAP, MARGIN, placePopup, type Rect } from './placePopup'
import { tourCopy as copy } from './tourCopy'
import { TOUR_PARTS, type TourPart } from './useLessonTour'
import './tour.css'

/** How long a stop's buttons ignore a press, so a double press does not pass a stop, or the tour, unread. */
export const STOP_DELAY_MS = 500

/** The highlight's edge stands this far outside the control. */
const HALO = 6
/** A control scrolled into view stands this far below the header, and its scroll margin in tour.css adds as much. */
const HEADER_GAP = 16
/** On a control wider than this twice over, the arrow points near its left end. */
const ARROW_REACH = 60
/** The arrow keeps clear of the pop-up's round corners. */
const ARROW_INSET = 24

/** The controls the tour points at: elements marked `data-tour` with one of these. */
type Anchor = 'dots' | 'tutor' | 'leave' | 'answers' | 'gaps'

const STOPS: Record<TourPart, Anchor[]> = {
  opening: ['dots', 'tutor', 'leave'],
  question: ['answers'],
  puzzle: ['gaps'],
}

interface Words {
  title: string
  body: string
  /** Names the control, for those who cannot see where the pop-up points. */
  control?: string
}

function wordsFor(anchor: Anchor, tutorMode: TutorMode, puzzleType?: string): Words {
  if (anchor === 'dots') return copy.dots
  if (anchor === 'leave') return copy.leave
  if (anchor === 'tutor') return tutorMode === 'scripted' ? copy.tutorHints : copy.tutorAi
  if (anchor === 'answers') return copy.question
  const { title, pieces, choices, typed } = copy.puzzle
  const body = puzzleType === 'tap_build_code' ? pieces : puzzleType === 'multiple_choice_code' ? choices : typed
  return { title, body }
}

/** A control can be marked in more than one place, e.g. the dots and their count. */
function find(player: HTMLElement | null, anchor: Anchor): Element[] {
  const marked = Array.from(player?.querySelectorAll(`[data-tour="${anchor}"]`) ?? [])
  return marked.filter((element) => element.checkVisibility?.() ?? true)
}

/** Where the screen starts for a control: for one in the card, below the header and the talking tutor's strip, which stay over it. */
function topFor(element: Element, player: HTMLElement | null, screenTop: number): number {
  if (!element.closest('.sp-card')) return screenTop
  const over = Array.from(player?.querySelectorAll('.sp-header, .sp-column') ?? [])
  return Math.max(screenTop, ...over.map((bar) => bar.getBoundingClientRect().bottom))
}

/** The one box round all the elements. */
function boxRound(elements: Element[]): Rect {
  const all = elements.map((element) => element.getBoundingClientRect())
  const top = Math.min(...all.map((box) => box.top))
  const left = Math.min(...all.map((box) => box.left))
  return {
    top,
    left,
    width: Math.max(...all.map((box) => box.right)) - left,
    height: Math.max(...all.map((box) => box.bottom)) - top,
  }
}

interface StopProps {
  anchor: Anchor
  words: Words
  /** "1 of 3"; none for a part's only stop. */
  count?: string
  /** The words on the button that moves on. */
  action: string
  playerRef: RefObject<HTMLElement | null>
  stageRef: RefObject<HTMLElement | null>
  onAction: () => void
  /** Left out when there is nothing to skip. */
  onSkip?: () => void
  onClose: () => void
}

/** One pop-up beside the control it explains, the rest of the screen dimmed. Mounted once per stop. */
function TourStop({ anchor, words, count, action, playerRef, stageRef, onAction, onSkip, onClose }: StopProps) {
  const titleId = useId()
  const bodyId = useId()
  const countId = useId()
  const screen = useRef<HTMLDivElement>(null)
  const spot = useRef<HTMLDivElement>(null)
  const popup = useRef<HTMLDivElement>(null)
  const arrow = useRef<HTMLSpanElement>(null)
  const shownAt = useRef(0)
  /** Where the page stood before this stop scrolled it; null when it did not. */
  const scrolledFrom = useRef<number | null>(null)
  /** Where the page belongs once this stop has closed. */
  const leaveAt = useRef(0)

  // Written to the elements, not kept in state: it runs on every scroll. In a layout
  // effect, so the pop-up is in its place before it is seen or focused.
  useLayoutEffect(() => {
    const place = () => {
      const elements = find(playerRef.current, anchor)
      if (elements.length === 0 || !screen.current || !spot.current || !popup.current || !arrow.current) return
      // The dimmed layer is what the pop-up is placed in, so it is measured, not the window.
      const frame = screen.current.getBoundingClientRect()
      const control = boxRound(elements)
      const box = {
        top: control.top - frame.top - HALO,
        left: control.left - frame.left - HALO,
        width: control.width + 2 * HALO,
        height: control.height + 2 * HALO,
      }
      for (const side of ['top', 'left', 'width', 'height'] as const) spot.current.style[side] = `${box[side]}px`

      const { width, height } = popup.current.getBoundingClientRect()
      const { top, left, side } = placePopup(
        box,
        { width, height },
        frame,
        topFor(elements[0], playerRef.current, frame.top) - frame.top,
        // The talking tutor stands below his button.
        anchor === 'tutor' ? 'above' : 'below',
      )
      popup.current.style.top = `${top}px`
      popup.current.style.left = `${left}px`
      popup.current.dataset.side = side
      const target = box.left + Math.min(box.width / 2, ARROW_REACH) - left
      arrow.current.style.left = `${Math.max(ARROW_INSET, Math.min(target, width - ARROW_INSET))}px`
    }
    place()

    // Capture, because a scroll inside the page does not bubble.
    window.addEventListener('scroll', place, { capture: true, passive: true })
    window.addEventListener('resize', place)
    // Fonts, the tutor and the code change size after they are drawn. What stands
    // beside the control is watched too: a title that wraps moves it, at the same size.
    const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(place)
    const beside = find(playerRef.current, anchor).flatMap((element) => Array.from(element.parentElement?.children ?? []))
    for (const element of new Set([...beside, popup.current])) if (element) observer?.observe(element)
    return () => {
      window.removeEventListener('scroll', place, { capture: true })
      window.removeEventListener('resize', place)
      observer?.disconnect()
    }
  }, [anchor, playerRef])

  // Before useModalFocus, whose return of focus may scroll the page.
  useEffect(
    () => () => {
      leaveAt.current = scrolledFrom.current ?? window.scrollY
    },
    [],
  )

  useModalFocus(true, popup, onClose)

  // After useModalFocus, so its own return of focus has been tried. The element that
  // held focus may have gone with its card, or there may have been none. The page then
  // goes back to where the learner had it.
  useEffect(() => {
    const card = stageRef.current
    return () => {
      if (document.activeElement === null || document.activeElement === document.body) {
        card?.focus({ preventScroll: true })
      }
      if (window.scrollY !== leaveAt.current) window.scrollTo({ top: leaveAt.current, behavior: 'instant' })
    }
  }, [stageRef])

  useEffect(() => {
    shownAt.current = performance.now()
  }, [])

  // Scrolls only when that shows the whole control with the pop-up beside it, or when none
  // of the control is on the screen. Otherwise the card keeps its place, its title in view,
  // and the pop-up lies over the bottom.
  useEffect(() => {
    scrolledFrom.current = null
    const [element] = find(playerRef.current, anchor)
    if (!element || !screen.current) return
    const control = boxRound([element])
    const frame = screen.current.getBoundingClientRect()
    const top = topFor(element, playerRef.current, frame.top)
    let { bottom } = frame
    if (element.closest('.sp-card')) {
      // The bar stays on the screen, over the card.
      bottom = Math.min(bottom, playerRef.current?.querySelector('.sp-footer')?.getBoundingClientRect().top ?? bottom)
    }
    const end = control.top + control.height
    if (control.top >= top && end <= bottom && popup.current?.dataset.side !== 'over') return
    if (end > top && control.top < bottom) {
      const page = document.documentElement
      const left = page.scrollHeight - page.clientHeight - window.scrollY
      const lift = Math.min(control.top - top - HEADER_GAP, left)
      const needed = HALO + GAP + (popup.current?.getBoundingClientRect().height ?? 0) + MARGIN
      if (control.top - lift < top || end - lift + needed > frame.bottom) return
    }
    scrolledFrom.current = window.scrollY
    const still = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false
    element.scrollIntoView?.({ block: 'start', behavior: still ? 'instant' : 'smooth' })
  }, [anchor, playerRef])

  // The lesson listens for keys on the document and the window. On the way down,
  // before any of them, every key but Tab and Escape stops here.
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Tab') return
      if (event.key === 'Escape') {
        // useModalFocus closes the pop-up; the tutor's panel leaves a handled Escape alone.
        event.preventDefault()
        // A held key must not close the next part too, which can follow on the same card.
        if (event.repeat) event.stopPropagation()
        return
      }
      event.stopPropagation()
      // A held key must not press each stop's button, and the lesson's Mod+Enter is not this button's.
      const presses = event.key === 'Enter' || event.key === ' '
      if (presses && (event.repeat || event.metaKey || event.ctrlKey)) event.preventDefault()
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [])

  /** Both buttons go through here. Escape does not: it ends the part at once. */
  const press = (run: () => void) => {
    if (performance.now() - shownAt.current >= STOP_DELAY_MS) run()
  }

  return createPortal(
    // Covers the lesson, so nothing behind can be pressed. A press here does nothing,
    // not even take focus out of the pop-up.
    <div ref={screen} className="tour pz-vars" onMouseDown={(event) => event.preventDefault()}>
      <div ref={spot} className="tour-spot" aria-hidden="true" />
      <div
        ref={popup}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={count ? `${bodyId} ${countId}` : bodyId}
        className="tour-popup"
      >
        <span ref={arrow} className="tour-arrow" aria-hidden="true" />
        <div className="tour-content">
          <h2 id={titleId} className="tour-title">
            {words.title}
          </h2>
          <p id={bodyId} className="tour-body">
            {words.body}
            {words.control && (
              <>
                {' '}
                <span className="sr-only">{words.control}</span>
              </>
            )}
          </p>
          <div className="tour-actions">
            {onSkip && (
              <button type="button" className="tour-skip" onClick={() => press(onSkip)}>
                {copy.skip}
              </button>
            )}
            {count && (
              <span id={countId} className="tour-count">
                {count}
              </span>
            )}
            <button
              type="button"
              data-autofocus
              className="sp-primary tour-next"
              onClick={() => press(onAction)}
            >
              {action}
            </button>
          </div>
        </div>
      </div>
    </div>,
    // Outside the player, which clips what hangs over its sides and stacks its bars.
    document.body,
  )
}

interface Props {
  part: TourPart
  seen: TourPart[]
  tutorMode: TutorMode
  /** The puzzle card's block type, which decides the puzzle's words. */
  puzzleType?: string
  /** Where the marked controls are looked for. */
  playerRef: RefObject<HTMLElement | null>
  /** Takes focus on closing, when what held it before has gone. */
  stageRef: RefObject<HTMLElement | null>
  onSeen: (parts: TourPart[]) => void
}

/** One part of the lesson tour: a pop-up for each of its controls that is on the page. */
export default function LessonTour({ part, seen, tutorMode, puzzleType, playerRef, stageRef, onSeen }: Props) {
  // Looked up once the player is on the page (its ref is not set before). The pop-up
  // therefore comes one render after the card, when the player has moved focus to it.
  const [stops, setStops] = useState<Anchor[]>([])
  const [at, setAt] = useState(0)
  const [closed, setClosed] = useState(false)
  useEffect(() => {
    setStops(STOPS[part].filter((anchor) => find(playerRef.current, anchor).length > 0))
  }, [part, playerRef])

  const anchor = stops[at]
  if (closed || !anchor) return null

  const end = (parts: TourPart[]) => {
    setClosed(true)
    onSeen(parts)
  }
  const last = at === stops.length - 1
  const othersLeft = TOUR_PARTS.some((other) => other !== part && !seen.includes(other))
  return (
    <TourStop
      key={anchor}
      anchor={anchor}
      words={wordsFor(anchor, tutorMode, puzzleType)}
      count={stops.length > 1 ? copy.count(at + 1, stops.length) : undefined}
      action={last ? copy.done : copy.next}
      playerRef={playerRef}
      stageRef={stageRef}
      onAction={last ? () => end([part]) : () => setAt(at + 1)}
      onSkip={last && !othersLeft ? undefined : () => end([...TOUR_PARTS])}
      onClose={() => end([part])}
    />
  )
}

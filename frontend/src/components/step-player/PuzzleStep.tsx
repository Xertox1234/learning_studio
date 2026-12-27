import {
  Fragment,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from 'react'
import {
  HINT_NOTE,
  HintButton,
  PuzzleCard,
  usePuzzle,
  type HintTarget,
  type PuzzleSpec,
} from '../puzzle'
import type { PuzzleState } from '../puzzle/puzzleStore'
import CodeText from './CodeText'
import StepFooter, { type Notice, type Primary } from './StepFooter'

/** How long "Checking…" shows before the verdict; none under reduced motion. */
export const CHECK_DELAY_MS = 600
/** What Check says when pressed before every gap is filled. */
export const FILL_FIRST = 'Fill every gap first.'
/** How long Undo stays after Start over. */
export const UNDO_MS = 6000

const reducedMotion = (): boolean =>
  typeof window.matchMedia === 'function' &&
  window.matchMedia('(prefers-reduced-motion: reduce)').matches

/** Undo's clock: time left, when it last resumed, and what is holding it. */
const IDLE_CLOCK = {
  left: 0,
  since: 0,
  /** The learner moved focus onto Undo: pauses. */
  focus: false,
  hover: false,
  /** Undo has focus, whoever put it there. */
  hasFocus: false,
  /** The focus on Undo is the one we placed after Start over. */
  placed: false,
}

interface StartedOver {
  before: PuzzleState
  /** The state right after the reset; any other state ends the notice and Undo. */
  after: PuzzleState
  hintsLeft: number
  pieces: number
  typing: boolean
}

/** "`a` is", "`a` and `b` are", "`a`, `b` and `c` are" … back in your pieces. */
function backInPieces(texts: readonly string[]): ReactNode {
  const codes = texts.map((t, i) => <code key={i}>{t}</code>)
  const last = codes.length - 1
  return (
    <>
      {codes.map((c, i) => (
        <Fragment key={i}>
          {i > 0 && (i === last ? ' and ' : ', ')}
          {c}
        </Fragment>
      ))}
      {codes.length === 1 ? ' is' : ' are'} back in your pieces.
    </>
  )
}

function undoLine(pieces: number, typing: boolean): string {
  const what =
    pieces > 0
      ? `your ${pieces} ${pieces === 1 ? 'piece' : 'pieces'}${typing ? ' and your typing' : ''}`
      : 'your typing'
  return `Changed your mind? Undo puts ${what} back.`
}

interface Props {
  spec: PuzzleSpec
  title: string
  isDark: boolean
  onNext: () => void
  /** Where hint use is recorded; omitted, hints still work but are not recorded. */
  hintTarget?: HintTarget
  /** Called with each checked answer's verdict, and whether a hint had been used by then. */
  onChecked?: (correct: boolean, hinted: boolean) => void
  /**
   * The single-key shortcuts (1 to 9 for pieces, H for a hint, Esc), which listen on the whole page.
   * On in a lesson, where the card is the page; off where the card is one part of a longer page.
   */
  shortcuts?: boolean
  /** An HTML puzzle's code and page marked together (PuzzleCard's `linked`). */
  linked?: boolean
}

/** A puzzle block as a card: the puzzle plus a Hint / Check / Continue footer. */
export default function PuzzleStep({
  spec,
  title,
  isDark,
  onNext,
  hintTarget,
  onChecked,
  shortcuts = true,
  linked = true,
}: Props) {
  const puzzle = usePuzzle(spec, hintTarget)
  const { store, status, complete, check, hintsLeft, hintMessage } = puzzle
  const snap = useSyncExternalStore(store.subscribe, store.getSnapshot)
  // Hints left when the learner last pressed Check, so a hint asked for after
  // a wrong check is shown in place of "Not quite".
  const [hintsAtCheck, setHintsAtCheck] = useState<number | null>(null)
  const [wrongOnce, setWrongOnce] = useState(false)

  // "Show answer" disappears once used; focus moves to Check, which is
  // enabled only after that render.
  const checkButton = useRef<HTMLButtonElement>(null)
  const focusCheck = useRef(false)
  useEffect(() => {
    if (!focusCheck.current) return
    focusCheck.current = false
    checkButton.current?.focus()
  }, [hintsLeft])

  // Timer ids live in one object that never changes, so the unmount cleanup sees the latest.
  const timerRef = useRef({ check: 0, undo: 0 })
  useEffect(() => {
    const timers = timerRef.current
    return () => {
      window.clearTimeout(timers.check)
      window.clearTimeout(timers.undo)
    }
  }, [])

  const [checking, setChecking] = useState(false)
  // Texts of the pieces the last wrong check sent back, for the line under "Not quite".
  const [returned, setReturned] = useState<string[]>([])
  const hintsNow = useRef(hintsLeft)
  useEffect(() => {
    hintsNow.current = hintsLeft
  }, [hintsLeft])

  const runCheck = useCallback(() => {
    // Every path here (button, Enter in a blank, Mod+Enter) is gated, but never start on a gap.
    if (timerRef.current.check || !store.isComplete() || store.isLocked()) return
    const finish = () => {
      timerRef.current.check = 0
      setChecking(false)
      // Start over or an edit during the delay leaves nothing to check.
      if (!store.isComplete() || store.isLocked()) return
      setHintsAtCheck(hintsNow.current)
      const result = check()
      const correct = Object.values(result).every(Boolean)
      onChecked?.(correct, hintsNow.current < 3)
      if (!correct) {
        setWrongOnce(true)
        setReturned(store.returnIncorrect().map((id) => store.tokenText(id).trim()))
      } else {
        setReturned([])
      }
    }
    if (reducedMotion()) return finish()
    setChecking(true)
    timerRef.current.check = window.setTimeout(finish, CHECK_DELAY_MS)
  }, [check, store, onChecked])

  // Start over: a notice, Undo for UNDO_MS, and the quiet outline on empty gaps.
  const [startedOver, setStartedOver] = useState<StartedOver | null>(null)
  const [undoExpired, setUndoExpired] = useState(false)
  // The state Undo put back: "Your answer is back." until the next change.
  const [restored, setRestored] = useState<PuzzleState | null>(null)
  // Undo's clock pauses while the pointer is on it, or while the learner put focus
  // there (WCAG 2.2.1). The focus we place there after Start over does not pause it.
  const [undoPaused, setUndoPaused] = useState(false)
  const undoClock = useRef({ ...IDLE_CLOCK })
  // Where focus goes after the next render: Undo once it appears, or a stable spot once it leaves.
  const pendingFocus = useRef<'undo' | 'stable' | null>(null)
  const undoButton = useRef<HTMLButtonElement>(null)
  const section = useRef<HTMLElement>(null)

  const onStartOver = useCallback(
    (before: PuzzleState) => {
      window.clearTimeout(timerRef.current.undo)
      setStartedOver({
        before,
        after: store.getSnapshot(),
        hintsLeft,
        pieces: Object.values(before.slots).reduce((n, ids) => n + ids.length, 0),
        typing: Object.values(before.text).some((t) => t !== ''),
      })
      setRestored(null)
      setUndoExpired(false)
      setUndoPaused(false)
      undoClock.current = { ...IDLE_CLOCK, left: UNDO_MS, since: Date.now() }
      timerRef.current.undo = window.setTimeout(() => setUndoExpired(true), UNDO_MS)
      // Start over is disabled now that the puzzle is empty; Undo takes the focus.
      pendingFocus.current = 'undo'
    },
    [store, hintsLeft],
  )
  const holdUndo = useCallback((reason: 'focus' | 'hover', on: boolean) => {
    const c = undoClock.current
    const was = c.focus || c.hover
    if (reason === 'hover') c.hover = on
    else {
      c.hasFocus = on
      // Our own focus after Start over doesn't count; a later focus by the learner does.
      c.focus = on && !c.placed
      if (!on) c.placed = false
    }
    const now = c.focus || c.hover
    if (!was && now) {
      window.clearTimeout(timerRef.current.undo)
      c.left -= Date.now() - c.since
      setUndoPaused(true)
    } else if (was && !now) {
      c.since = Date.now()
      timerRef.current.undo = window.setTimeout(() => setUndoExpired(true), Math.max(0, c.left))
      setUndoPaused(false)
    }
  }, [])

  // Any store change after the reset (a piece, typing, a hint, a check) ends the notice.
  const untouched =
    startedOver !== null && snap === startedOver.after && hintsLeft === startedOver.hintsLeft
  const undoOpen = untouched && !undoExpired
  // The outline stays through a hint; a placement, typing or check ends it.
  const fresh =
    startedOver !== null &&
    snap.slots === startedOver.after.slots &&
    snap.text === startedOver.after.text &&
    snap.marks === startedOver.after.marks
  useEffect(() => {
    if (undoOpen) return
    window.clearTimeout(timerRef.current.undo)
    // Undo left while it had focus: don't drop focus to the page.
    const c = undoClock.current
    if (c.hasFocus) pendingFocus.current = 'stable'
    undoClock.current = { ...IDLE_CLOCK }
  }, [undoOpen])

  useEffect(() => {
    const target = pendingFocus.current
    if (!target) return
    pendingFocus.current = null
    if (target === 'undo') {
      undoClock.current.placed = true
      undoButton.current?.focus()
      return
    }
    // The first piece still in the bank, else the card itself.
    const card = section.current?.querySelector<HTMLElement>('.pz-puzzle')
    const piece = card?.querySelector<HTMLElement>('.pz-token:not([aria-disabled="true"])')
    ;(piece ?? card)?.focus()
  })

  const runUndo = useCallback(() => {
    if (!startedOver) return
    window.clearTimeout(timerRef.current.undo)
    store.restore(startedOver.before)
    setRestored(store.getSnapshot())
    setStartedOver(null)
    undoClock.current = { ...IDLE_CLOCK }
    pendingFocus.current = 'stable'
  }, [startedOver, store])

  let notice: Notice | undefined
  if (untouched && startedOver) {
    notice = {
      head: 'Started over',
      explain: 'Every gap is empty and all pieces are back. Your hints stay used.',
      next: undoOpen ? undoLine(startedOver.pieces, startedOver.typing) : undefined,
    }
  } else if (restored && snap === restored && Object.keys(snap.marks).length === 0) {
    notice = { head: 'Your answer is back.' }
  }
  const undo = useMemo(
    () =>
      undoOpen
        ? { label: 'Undo', run: runUndo, hold: holdUndo, paused: undoPaused }
        : undefined,
    [undoOpen, runUndo, holdUndo, undoPaused],
  )

  const right = Object.values(snap.marks).filter((m) => m === 'correct').length
  const score = status === 'incorrect' ? `${right} of ${spec.blanks.length} right` : undefined
  const detail =
    returned.length > 0 ? backInPieces(returned) : 'Change the marked parts and check again.'

  // Check pressed before every gap is filled: the reason shows until the next change.
  const [blockedAt, setBlockedAt] = useState<{ snap: PuzzleState; hintsLeft: number } | null>(null)
  const showReason =
    blockedAt !== null && snap === blockedAt.snap && hintsLeft === blockedAt.hintsLeft
  const primary: Primary = useMemo(
    () =>
      status === 'correct'
        ? { label: 'Continue', enabled: true, run: onNext }
        : {
            label: 'Check',
            enabled: complete && status === 'answering',
            run: runCheck,
            // After "Not quite" the verdict already says what to do, so pressing adds nothing.
            blocked: () => {
              if (status === 'answering' && !store.isComplete()) {
                setBlockedAt({ snap: store.getSnapshot(), hintsLeft: hintsNow.current })
              }
            },
          },
    [status, complete, onNext, runCheck, store],
  )

  const onEnter = useCallback(() => {
    if (primary.enabled) primary.run()
    else primary.blocked?.()
  }, [primary])

  const hintIsNewer = hintsAtCheck === null || hintsLeft < hintsAtCheck
  const message = hintMessage && (status === 'answering' || hintIsNewer) ? hintMessage : undefined
  const showNote = status !== 'correct' && (hintsLeft < 3 || wrongOnce)

  return (
    <>
      <section className="sp-card" ref={section}>
        {title && <h2 className="sp-card-title">{title}</h2>}
        <div data-tour="gaps">
          <PuzzleCard
            puzzle={puzzle}
            spec={spec}
            isDark={isDark}
            onEnter={onEnter}
            onStartOver={onStartOver}
            shortcuts={shortcuts}
            fresh={fresh}
            linked={linked}
          />
        </div>
      </section>
      <StepFooter
        status={status}
        explanation={spec.explanation ? <CodeText text={spec.explanation} /> : null}
        primary={primary}
        message={message}
        aside={<HintButton puzzle={puzzle} shortcut={shortcuts} onAnswerShown={() => (focusCheck.current = true)} />}
        // The tutor's hints panel walks the same hints as the Hint button beside it.
        puzzle={puzzle}
        primaryButtonRef={checkButton}
        note={showNote ? HINT_NOTE : null}
        score={score}
        detail={detail}
        notice={notice}
        undo={undo}
        undoButtonRef={undoButton}
        checking={checking}
        reason={showReason ? FILL_FIRST : undefined}
      />
    </>
  )
}

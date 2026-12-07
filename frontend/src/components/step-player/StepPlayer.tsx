import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { X } from 'lucide-react'
import type { LessonBlock, LessonCard } from './lessonCards'
import PuzzleStep from './PuzzleStep'
import QuizStep, { type QuizValue } from './QuizStep'
import StepFooter, { type Primary } from './StepFooter'
import '../puzzle/puzzle.css'
import './step-player.css'

interface Props {
  cards: LessonCard[]
  /** The lesson page's own renderer for reading blocks. */
  renderReading: (blocks: LessonBlock[]) => ReactNode
  /** Leave the lesson (the header's close button and the completion screen). */
  onExit: () => void
  /** Called once, when the learner reaches the end. */
  onComplete?: () => void
  isDark?: boolean
  /** The lesson page's id, so hints used on its puzzles can be recorded. */
  pageId?: number
  /** The card to open at, e.g. where the learner left off. */
  initialIndex?: number
  /** Called each time the learner moves to another card (not on the first one shown). */
  onIndexChange?: (index: number) => void
  /** True when the learner's place is stored, so leaving now loses nothing. */
  progressSaved?: boolean
  /** Shown as crumbs in the header; both are optional. */
  courseTitle?: string
  lessonTitle?: string
}

function Progress({ index, total }: { index: number; total: number }) {
  return (
    <div
      className="sp-progress"
      role="progressbar"
      aria-label="Lesson progress"
      aria-valuemin={0}
      aria-valuemax={total}
      aria-valuenow={index}
      aria-valuetext={index < total ? `Card ${index + 1} of ${total}` : 'Finished'}
    >
      {Array.from({ length: total }, (_, i) => (
        <span
          key={i}
          aria-hidden
          className={i < index ? 'sp-dot sp-dot-done' : i === index ? 'sp-dot sp-dot-now' : 'sp-dot'}
        />
      ))}
    </div>
  )
}

function ReadingStep({ blocks, render, onNext }: { blocks: LessonBlock[]; render: Props['renderReading']; onNext: () => void }) {
  const primary: Primary = useMemo(() => ({ label: 'Continue', enabled: true, run: onNext }), [onNext])
  return (
    <>
      <section className="sp-card sp-reading">{render(blocks)}</section>
      <StepFooter status="reading" explanation={null} primary={primary} />
    </>
  )
}

function BrokenStep({ error, onNext }: { error: string; onNext: () => void }) {
  const primary: Primary = useMemo(() => ({ label: 'Continue', enabled: true, run: onNext }), [onNext])
  return (
    <>
      <section className="sp-card">
        <p className="sp-notice" role="note">
          {error}
        </p>
      </section>
      <StepFooter status="reading" explanation={null} primary={primary} />
    </>
  )
}

/** A lesson shown one card at a time, with a progress bar and a Check / Continue footer. */
export default function StepPlayer({
  cards,
  renderReading,
  onExit,
  onComplete,
  isDark = false,
  pageId,
  courseTitle,
  lessonTitle,
  initialIndex = 0,
  onIndexChange,
  progressSaved = false,
}: Props) {
  const [index, setIndex] = useState(() => Math.min(Math.max(0, initialIndex), Math.max(0, cards.length - 1)))
  const next = useCallback(() => setIndex((i) => Math.min(i + 1, cards.length)), [cards.length])
  const stage = useRef<HTMLDivElement>(null)
  const finished = cards.length > 0 && index >= cards.length

  const onCompleteRef = useRef(onComplete)
  useEffect(() => {
    onCompleteRef.current = onComplete
  }, [onComplete])
  useEffect(() => {
    if (finished) onCompleteRef.current?.()
  }, [finished])

  const onIndexChangeRef = useRef(onIndexChange)
  useEffect(() => {
    onIndexChangeRef.current = onIndexChange
  }, [onIndexChange])

  // A new card takes focus, so keyboard and screen-reader users start at its top.
  // Compared with the last card handled, not a first-run flag, which StrictMode's
  // second effect run would defeat: the card shown on mount is never reported.
  const shown = useRef(index)
  useEffect(() => {
    if (shown.current === index) return
    shown.current = index
    stage.current?.focus()
    onIndexChangeRef.current?.(index)
  }, [index])

  if (cards.length === 0) {
    return (
      <div className="pz-vars sp-player">
        <p className="sp-notice">This lesson has no content yet.</p>
      </div>
    )
  }

  const card = cards[index]

  let body: ReactNode
  if (finished || !card) {
    body = (
      <section className="sp-card sp-finished">
        <p className="sp-finished-mark" aria-hidden>
          {'>>>'}
        </p>
        <h2 className="sp-finished-title">Lesson complete</h2>
        <p className="sp-finished-body">
          You worked through all {cards.length} {cards.length === 1 ? 'card' : 'cards'}.
        </p>
        <button type="button" className="sp-primary" onClick={onExit}>
          Back to the course
        </button>
      </section>
    )
  } else if (card.kind === 'reading') {
    body = <ReadingStep key={index} blocks={card.blocks} render={renderReading} onNext={next} />
  } else if (card.kind === 'quiz') {
    body = <QuizStep key={index} value={(card.block.value ?? {}) as QuizValue} onNext={next} />
  } else if (card.kind === 'broken') {
    body = <BrokenStep key={index} error={card.error} onNext={next} />
  } else if (card.parsed.ok) {
    body = (
      <PuzzleStep
        key={index}
        spec={card.parsed.spec}
        title={card.title}
        isDark={isDark}
        onNext={next}
        hintTarget={pageId === undefined ? undefined : { pageId, puzzleKey: card.block.id ?? '' }}
      />
    )
  } else {
    body = <BrokenStep key={index} error={card.parsed.error} onNext={next} />
  }

  return (
    <div className="pz-vars sp-player">
      <header className="sp-header">
        <button
          type="button"
          className="sp-icon-btn"
          onClick={onExit}
          aria-label={progressSaved ? 'Leave the lesson. Your progress is saved' : 'Leave the lesson'}
        >
          <X aria-hidden />
        </button>
        {(courseTitle || lessonTitle) && (
          <p className="sp-crumbs">
            {courseTitle && <span className="sp-crumb">{courseTitle}</span>}
            {courseTitle && lessonTitle && (
              <span className="sp-crumb-sep" aria-hidden>
                {'\u203A'}
              </span>
            )}
            {lessonTitle && <span className="sp-crumb sp-crumb-now">{lessonTitle}</span>}
          </p>
        )}
        <Progress index={Math.min(index, cards.length)} total={cards.length} />
        <p className="sp-count">
          {finished ? (
            'Finished'
          ) : (
            <>
              <span className="sp-count-long">{`Card ${index + 1} of ${cards.length}`}</span>
              <span className="sp-count-short" aria-hidden>{`${index + 1}/${cards.length}`}</span>
            </>
          )}
        </p>
      </header>
      <div className="sp-stage" ref={stage} tabIndex={-1} aria-label="Lesson card">
        {body}
      </div>
    </div>
  )
}

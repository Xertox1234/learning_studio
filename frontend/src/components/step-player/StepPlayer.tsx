import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { X } from 'lucide-react'
import type { LessonBlock, LessonCard } from './lessonCards'
import PuzzleStep from './PuzzleStep'
import QuizStep, { type QuizValue } from './QuizStep'
import StepFooter, { type Primary } from './StepFooter'
import { StepTutorProvider } from './StepTutor'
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
  /** The lesson page's id: hints used on its puzzles are recorded, and the tutor can be asked. */
  pageId?: number
  /** Fill the screen: the bars span its width and the card sits in the middle. */
  fullScreen?: boolean
  /** The learner's points for this lesson are already fixed, so tutor help costs nothing. */
  pointsSettled?: boolean
  /** A first card before the lesson's own, e.g. its title and objectives. */
  opening?: ReactNode
  /** Shown on the completion screen, above its button, e.g. a link to the next lesson. */
  closing?: ReactNode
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
        <span key={i} className={i < index ? 'sp-seg sp-seg-done' : i === index ? 'sp-seg sp-seg-now' : 'sp-seg'} />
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

function OpeningStep({ children, onNext }: { children: ReactNode; onNext: () => void }) {
  const primary: Primary = useMemo(() => ({ label: 'Start', enabled: true, run: onNext }), [onNext])
  return (
    <>
      <section className="sp-card sp-opening">{children}</section>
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
  fullScreen = false,
  pointsSettled = false,
  opening,
  closing,
}: Props) {
  // The opening card, when there is one, is step 0 and the lesson's cards follow it.
  const lead = opening ? 1 : 0
  const total = cards.length + lead
  const playerClass = fullScreen ? 'pz-vars sp-player sp-player-full' : 'pz-vars sp-player'
  const [index, setIndex] = useState(0)
  const next = useCallback(() => setIndex((i) => Math.min(i + 1, total)), [total])
  const stage = useRef<HTMLDivElement>(null)
  const finished = cards.length > 0 && index >= total

  const onCompleteRef = useRef(onComplete)
  useEffect(() => {
    onCompleteRef.current = onComplete
  }, [onComplete])
  useEffect(() => {
    if (finished) onCompleteRef.current?.()
  }, [finished])

  // A new card takes focus, so keyboard and screen-reader users start at its top.
  const first = useRef(true)
  useEffect(() => {
    if (first.current) {
      first.current = false
      return
    }
    stage.current?.focus()
  }, [index])

  if (cards.length === 0) {
    return (
      <div className={playerClass}>
        <div className="sp-stage">
          <section className="sp-card">
            {opening}
            <p className="sp-notice">This lesson has no content yet.</p>
            {fullScreen && (
              <button type="button" className="sp-primary sp-leave" onClick={onExit}>
                Back to the course
              </button>
            )}
          </section>
        </div>
      </div>
    )
  }

  const card = cards[index - lead]

  let body: ReactNode
  if (opening && index === 0) {
    body = (
      <OpeningStep key="opening" onNext={next}>
        {opening}
      </OpeningStep>
    )
  } else if (finished || !card) {
    body = (
      <section className="sp-card sp-finished">
        <p className="sp-finished-mark" aria-hidden>
          {'>>>'}
        </p>
        <h2 className="sp-finished-title">Lesson complete</h2>
        <p className="sp-finished-body">
          You worked through all {cards.length} {cards.length === 1 ? 'card' : 'cards'}.
        </p>
        {closing ? <div className="sp-closing">{closing}</div> : null}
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

  // The card the tutor is asked about: its block id, as the server knows it.
  const cardBlock = !card ? undefined : card.kind === 'reading' ? card.blocks[0] : card.kind === 'broken' ? undefined : card.block
  const scored = card?.kind === 'quiz' || card?.kind === 'puzzle'
  const chat =
    pageId === undefined
      ? undefined
      : { pageId, cardKey: cardBlock?.id ?? '', costsPoints: scored && !pointsSettled }

  return (
    <div className={playerClass}>
      <header className="sp-header">
        <button type="button" className="sp-icon-btn" onClick={onExit} aria-label="Leave the lesson">
          <X aria-hidden />
        </button>
        <Progress index={Math.min(index, total)} total={total} />
      </header>
      <div className="sp-stage" ref={stage} tabIndex={-1} role="group" aria-label="Lesson card">
        <StepTutorProvider chat={chat}>{body}</StepTutorProvider>
      </div>
    </div>
  )
}

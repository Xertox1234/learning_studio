import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { X } from 'lucide-react'
import { cardTitle, hasStoredHints, type LessonBlock, type LessonCard } from './lessonCards'
import ConceptStep, { type ConceptValue } from './ConceptStep'
import PuzzleStep from './PuzzleStep'
import QuizStep from './QuizStep'
import RecapStep from './RecapStep'
import StepFooter, { type Primary } from './StepFooter'
import { StepTutorProvider } from './StepTutor'
import LessonFilm, { type LessonVideo, type RecapVideo } from '../lesson/LessonFilm'
import LessonTour from '../tour/LessonTour'
import type { TourPart } from '../tour/useLessonTour'
import type { Character } from '../tutor'
import type { TutorMode } from './tutorMode'
import type { LessonVoice } from './lessonVoice'
import { START_DELAY_MS } from './startDelay'
import type { QuizValue } from './useQuiz'
import type { Lit } from './tutorLook'
import '../puzzle/puzzle.css'
import './step-player.css'
import './tutor-column.css'

interface Props {
  cards: LessonCard[]
  /** The lesson page's own renderer for reading blocks. */
  renderReading: (blocks: LessonBlock[]) => ReactNode
  /** Leave the lesson (the header's close button and the completion screen). */
  onExit: () => void
  /** Called once, when the learner reaches the end. */
  onComplete?: () => void
  /** Called when the end is reached but a broken card withholds completion. */
  onBrokenFinished?: () => void
  isDark?: boolean
  /** The lesson page's id: hints used on its puzzles are recorded, and the tutor can be asked. */
  pageId?: number
  /** Fill the screen: the bars span its width and the card sits in the middle. */
  fullScreen?: boolean
  /**
   * The learner's points for this lesson are already fixed, so tutor help costs
   * nothing. null while that is not known yet.
   */
  pointsSettled?: boolean | null
  /** What tutor help has left each card worth, by block id, as the server last said. */
  cardPoints?: Record<string, number>
  /** AI answers questions, or 'scripted': the tutor hands out the card's own hints. Default AI. */
  tutorMode?: TutorMode
  /** The hints are there because the learner's AI help ended: the tutor panel says how it comes back. */
  aiUpgrade?: boolean
  /** The lesson's course is free: a switch to hints mid-visit brings no upgrade note. */
  courseIsFree?: boolean
  /** A card before all the others, e.g. what the lesson's chapter covers. */
  chapterIntro?: ReactNode
  /** A card before the lesson's own, e.g. its title and objectives. */
  opening?: ReactNode
  /** A film after the opening card, which Start sets going. It can be skipped and is never required. */
  introVideo?: LessonVideo | null
  /** A film that asks the lesson's last question. It takes that card's place and leaves its block id, so points and progress stay. */
  recapVideo?: RecapVideo | null
  /** Shown on the completion screen, above its button, e.g. a link to the next lesson. */
  closing?: ReactNode
  /** The card to open at, e.g. where the learner left off. */
  initialIndex?: number
  /** Called each time the learner moves to another card (not on the first one shown). */
  onIndexChange?: (index: number) => void
  /** Called once for each quiz or puzzle card, with how the learner's first try at it went. */
  onFirstTry?: (cardKey: string, correct: boolean, hinted: boolean) => void
  /**
   * The cards are a practice set, not a lesson: the end says so and shows `closing` in
   * place of "Lesson complete", and hints are left to `onFirstTry` to report.
   */
  practice?: boolean
  /** True when the learner's place is stored, so leaving now loses nothing. */
  progressSaved?: boolean
  /** Shown as crumbs in the header; both are optional. */
  courseTitle?: string
  lessonTitle?: string
  /** Which tutor robot stands in the footer. */
  tutorCharacter?: Character
  /** Given, the tutor chat lets the learner pick another tutor. */
  onTutorCharacterChange?: (character: Character) => void
  /**
   * The tutor's recorded lines: he then stands big beside every card, the leading ones
   * too, and talks about the lesson's own. 'loading' keeps his place free. Without them he stands in the footer, silent.
   */
  voice?: LessonVoice | 'loading' | null
  /** Given, a pop-up explains the player's controls the first time each part matters. */
  tour?: { seen: TourPart[]; onSeen: (parts: TourPart[]) => void }
}

const RECAP_START = { asked: false, spoken: false, over: false }

function Progress({ index, total, label }: { index: number; total: number; label: string }) {
  return (
    <div
      className="sp-progress"
      data-tour="dots"
      role="progressbar"
      aria-label={label}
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

/** A card that is not one of the lesson's own: the page fills it, and its button moves on. */
function LeadingStep({ label, children, onNext }: { label: string; children: ReactNode; onNext: () => void }) {
  const primary: Primary = useMemo(() => ({ label, enabled: true, run: onNext }), [label, onNext])
  return (
    <>
      <section className="sp-card sp-opening">{children}</section>
      <StepFooter status="reading" explanation={null} primary={primary} />
    </>
  )
}

/** The lesson's intro film. Its button says Skip until the film has ended or can't be played. */
function FilmStep({ video, onNext }: { video: LessonVideo; onNext: () => void }) {
  const [done, setDone] = useState(false)
  const label = done ? 'Continue' : 'Skip'
  const primary: Primary = useMemo(() => ({ label, enabled: true, run: onNext }), [label, onNext])
  return (
    <>
      <section className="sp-card sp-film">
        <h2 className="sr-only">{video.title}</h2>
        <LessonFilm video={video} start="polite" onDone={() => setDone(true)} />
      </section>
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

/** A quiz or puzzle card's block id: what the server knows the question by. */
function cardKeyOf(card: LessonCard | undefined): string | undefined {
  return card?.kind === 'quiz' || card?.kind === 'puzzle' ? card.block.id : undefined
}

/** A lesson shown one card at a time, with a progress bar and a Check / Continue footer. */
export default function StepPlayer({
  cards,
  renderReading,
  onExit,
  onComplete,
  onBrokenFinished,
  isDark = false,
  pageId,
  fullScreen = false,
  pointsSettled = false,
  cardPoints,
  tutorMode = 'ai',
  aiUpgrade = false,
  courseIsFree,
  chapterIntro,
  opening,
  introVideo,
  recapVideo,
  closing,
  courseTitle,
  lessonTitle,
  initialIndex = 0,
  onIndexChange,
  onFirstTry,
  practice = false,
  progressSaved = false,
  tutorCharacter,
  onTutorCharacterChange,
  voice,
  tour,
}: Props) {
  // The chapter card, the opening card and the film, those there are, are the first steps and
  // the lesson's cards follow them. initialIndex and onIndexChange count the lesson's
  // own cards, so a saved place means the same card however many lead.
  const leading = [
    { key: 'chapter' as const, label: 'Continue', content: chapterIntro },
    { key: 'opening' as const, label: 'Start', content: opening },
    { key: 'film' as const, label: 'Skip', content: introVideo ? introVideo.title : null }, // drawn by FilmStep
  ].filter((step) => Boolean(step.content))
  const lead = leading.length
  const total = cards.length + lead
  const [chatOpen, setChatOpen] = useState(false)
  // The talking tutor stands beside the card, and which part of it he lights up.
  const [beside, setBeside] = useState<{ shown: boolean; lit: Lit | null }>({ shown: false, lit: null })
  const onBesideChange = useCallback((shown: boolean, lit: Lit | null) => setBeside({ shown, lit }), [])
  const [index, setIndex] = useState(() =>
    initialIndex > 0 && cards.length > 0 ? Math.min(initialIndex, cards.length - 1) + lead : 0,
  )
  const next = useCallback(() => setIndex((i) => Math.min(i + 1, total)), [total])
  // When a leading card's button last brought the next card; never, for the first card shown.
  const broughtAt = useRef(-Infinity)
  const leaveLeadingCard = useCallback(() => {
    const now = performance.now()
    if (now - broughtAt.current < START_DELAY_MS) return
    broughtAt.current = now
    next()
  }, [next])
  const stage = useRef<HTMLDivElement>(null)
  const root = useRef<HTMLDivElement>(null)
  const header = useRef<HTMLElement>(null)
  const empty = cards.length === 0

  // The open chat's column starts under the sticky header, so the CSS needs the
  // header's height. Without a measure the CSS falls back to 61px, one row.
  useEffect(() => {
    const element = header.current
    if (!element || typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(([entry]) => {
      const height = entry?.borderBoxSize?.[0]?.blockSize ?? element.getBoundingClientRect().height
      if (height > 0) root.current?.style.setProperty('--sp-head-h', `${Math.round(height)}px`)
    })
    observer.observe(element)
    return () => observer.disconnect()
  }, [empty])
  // A lesson containing a card that couldn't be shown must not count as
  // complete: the learner never had the chance to answer it. Broken cards
  // stay skippable for reading the rest, but completion is withheld.
  const hasBrokenCard = cards.some(
    (card) => card.kind === 'broken' || (card.kind === 'puzzle' && !card.parsed.ok),
  )
  const finished = cards.length > 0 && index >= total
  // The finished screen has no footer, so no chat is drawn there: the card keeps its full width.
  const playerClass = [
    'pz-vars sp-player',
    fullScreen && 'sp-player-full',
    chatOpen && !finished && 'sp-chat-open',
    beside.shown && 'sp-voice-open',
  ]
    .filter(Boolean)
    .join(' ')

  const onCompleteRef = useRef(onComplete)
  useEffect(() => {
    onCompleteRef.current = onComplete
  }, [onComplete])

  const onBrokenFinishedRef = useRef(onBrokenFinished)
  useEffect(() => {
    onBrokenFinishedRef.current = onBrokenFinished
  }, [onBrokenFinished])
  useEffect(() => {
    if (!finished) return
    if (hasBrokenCard) onBrokenFinishedRef.current?.()
    else onCompleteRef.current?.()
  }, [finished, hasBrokenCard])

  const onIndexChangeRef = useRef(onIndexChange)
  useEffect(() => {
    onIndexChangeRef.current = onIndexChange
  }, [onIndexChange])

  // Cards already tried on this visit, so a second try or a restart is not reported.
  const tried = useRef(new Set<string>())
  // Cards the tutor has answered about on this visit.
  const asked = useRef(new Set<string>())
  const onTutorAnswer = useCallback((cardKey: string) => void asked.current.add(cardKey), [])
  const shownKey = cardKeyOf(cards[index - lead])
  const reportTry = useCallback(
    (correct: boolean, hinted = false) => {
      if (!shownKey || tried.current.has(shownKey)) return
      tried.current.add(shownKey)
      onFirstTry?.(shownKey, correct, hinted || asked.current.has(shownKey))
    },
    [shownKey, onFirstTry],
  )

  // How far the recap is: the tutor and the tour keep out of its way.
  const [recap, setRecap] = useState(RECAP_START)
  const onRecapAsked = useCallback((spoken: boolean) => setRecap({ asked: true, spoken, over: false }), [])
  const onRecapOver = useCallback(() => setRecap((at) => ({ ...at, over: true })), [])

  const restart = useCallback(() => {
    setRecap(RECAP_START)
    // The card-change effect does not report a leading card, so say the
    // lesson is being opened at its first lesson card from there too.
    if (lead > 0) onIndexChangeRef.current?.(0)
    setIndex(0)
  }, [lead])

  // A new card takes focus, so keyboard and screen-reader users start at its top.
  // Compared with the last card handled, not a first-run flag, which StrictMode's
  // second effect run would defeat: the card shown on mount is never reported.
  const shown = useRef(index)
  useEffect(() => {
    if (shown.current === index) return
    shown.current = index
    // Full screen, the page is the lesson's own to scroll. Focus alone would leave it where
    // the last card was read, when the new card covers the whole screen from there.
    stage.current?.focus({ preventScroll: fullScreen })
    if (fullScreen) stage.current?.scrollIntoView?.({ block: 'start' })
    if (index >= lead) onIndexChangeRef.current?.(index - lead)
  }, [index, lead, fullScreen])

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
  const recapping = Boolean(recapVideo) && !practice && card?.kind === 'quiz' && index === total - 1
  const filmFirst = recapping && !recap.asked

  let body: ReactNode
  const front = leading[index]
  if (front?.key === 'film' && introVideo) {
    body = <FilmStep key="film" video={introVideo} onNext={leaveLeadingCard} />
  } else if (front) {
    body = (
      <LeadingStep key={front.key} label={front.label} onNext={leaveLeadingCard}>
        {front.content}
      </LeadingStep>
    )
  } else if (practice && (finished || !card)) {
    body = (
      <section className="sp-card sp-finished">
        <p className="sp-finished-mark" aria-hidden>
          {'>>>'}
        </p>
        <h2 className="sp-finished-title">Practice done</h2>
        {closing ? <div className="sp-closing">{closing}</div> : null}
        <button type="button" className="sp-primary" onClick={onExit}>
          Back to the dashboard
        </button>
      </section>
    )
  } else if (finished || !card) {
    body = (
      <section className="sp-card sp-finished">
        <p className="sp-finished-mark" aria-hidden>
          {'>>>'}
        </p>
        <h2 className="sp-finished-title">{hasBrokenCard ? 'Lesson not complete' : 'Lesson complete'}</h2>
        <p className="sp-finished-body">
          {hasBrokenCard
            ? "A card in this lesson couldn't be shown, so the lesson hasn't been marked as complete."
            : `You worked through all ${cards.length} ${cards.length === 1 ? 'card' : 'cards'}.`}
        </p>
        {closing ? <div className="sp-closing">{closing}</div> : null}
        {hasBrokenCard ? (
          <button type="button" className="sp-primary" onClick={restart}>
            Restart lesson
          </button>
        ) : null}
        <button type="button" className="sp-primary" onClick={onExit}>
          Back to the course
        </button>
      </section>
    )
  } else if (card.kind === 'reading') {
    body = <ReadingStep key={index} blocks={card.blocks} render={renderReading} onNext={next} />
  } else if (card.kind === 'quiz' && recapping && recapVideo) {
    body = (
      <RecapStep
        key={index}
        value={(card.block.value ?? {}) as QuizValue}
        video={recapVideo}
        onAsked={onRecapAsked}
        onOver={onRecapOver}
        onChecked={reportTry}
        onNext={next}
      />
    )
  } else if (card.kind === 'quiz') {
    body = <QuizStep key={index} value={(card.block.value ?? {}) as QuizValue} onChecked={reportTry} onNext={next} />
  } else if (card.kind === 'concept') {
    body = (
      <ConceptStep key={index} value={(card.block.value ?? {}) as ConceptValue} isDark={isDark} onNext={next} />
    )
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
        hintTarget={pageId === undefined || practice ? undefined : { pageId, puzzleKey: card.block.id ?? '' }}
        onChecked={reportTry}
      />
    )
  } else {
    body = <BrokenStep key={index} error={card.parsed.error} onNext={next} />
  }

  // The part of the tour this card calls for, if the learner has not seen it. The opening
  // part comes first, on the lesson's opening card. A lesson resumed partway has passed that
  // card, so there it comes on the card the lesson opens at, before that card's own part.
  const passedOpening = Boolean(opening) && Boolean(card) && tour?.seen.includes('opening') === false
  let part: TourPart | undefined
  if (filmFirst) part = undefined // the question it explains is not there yet
  else if (front?.key === 'opening' || passedOpening) part = 'opening'
  else if (card?.kind === 'quiz') part = 'question'
  else if (card?.kind === 'puzzle' && card.parsed.ok) part = 'puzzle'

  // The card the tutor is asked about: its block id, as the server knows it.
  const cardBlock = !card ? undefined : card.kind === 'reading' ? card.blocks[0] : card.kind === 'broken' ? undefined : card.block
  // On a card without words of his the talking tutor only stands by: a leading card, or a
  // concept card, which has its own narrator.
  const voiceCard = card?.kind === 'concept' ? undefined : cardBlock?.id
  const touring = Boolean(tour && part && !tour.seen.includes(part))
  // The server scores a quiz or puzzle only by its block id (lesson_points.scoring_keys).
  const scored = (card?.kind === 'quiz' || card?.kind === 'puzzle') && Boolean(cardBlock?.id)
  const chat =
    pageId === undefined
      ? undefined
      : {
          pageId,
          cardKey: cardBlock?.id ?? '',
          costsPoints: !scored ? false : pointsSettled === null ? null : !pointsSettled,
          mode: tutorMode,
          upgrade: aiUpgrade,
          courseIsFree,
          // Read from the card's blocks as the server reads them: a reading card is keyed by its
          // first block (often a heading), and its exercise may sit further down.
          // A puzzle card walks its own hints instead (PuzzleStep hands the puzzle to the panel).
          storedHints: card?.kind === 'reading' ? card.blocks.some(hasStoredHints) : hasStoredHints(cardBlock),
          // Counted as the header counts, the leading cards included.
          cardLabel: cardTitle(card) || `Card ${Math.min(index, total - 1) + 1}`,
        }

  return (
    <div ref={root} className={playerClass} data-lit={beside.lit ?? undefined}>
      <header ref={header} className="sp-header">
        <button
          type="button"
          className="sp-icon-btn"
          data-tour="leave"
          onClick={onExit}
          aria-label={
            practice ? 'Leave practice' : progressSaved ? 'Leave the lesson. Your progress is saved' : 'Leave the lesson'
          }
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
        <Progress index={Math.min(index, total)} total={total} label={practice ? 'Practice progress' : 'Lesson progress'} />
        <p className="sp-count" data-tour="dots">
          {finished ? (
            'Finished'
          ) : (
            <>
              <span className="sp-count-long">{`Card ${index + 1} of ${total}`}</span>
              <span className="sp-count-short" aria-hidden>{`${index + 1}/${total}`}</span>
            </>
          )}
        </p>
      </header>
      <StepTutorProvider
        chat={chat}
        knownWorth={cardPoints}
        onOpenChange={setChatOpen}
        onAnswer={onTutorAnswer}
        character={tutorCharacter}
        onCharacterChange={onTutorCharacterChange}
        voice={voice}
        voiceCard={voiceCard}
        voicePlace={!finished}
        voiceReady={!touring && !filmFirst}
        voiceOpening={!(recapping && recap.spoken)}
        voicePraiseWaits={recapping && !recap.over}
        onBesideChange={onBesideChange}
      >
        <div className="sp-stage" ref={stage} tabIndex={-1} role="group" aria-label="Lesson card">
          {body}
        </div>
      </StepTutorProvider>
      {tour && part && touring && (
        <LessonTour
          key={part}
          part={part}
          seen={tour.seen}
          tutorMode={tutorMode}
          puzzleType={card?.kind === 'puzzle' ? card.block.type : undefined}
          playerRef={root}
          stageRef={stage}
          onSeen={tour.onSeen}
        />
      )}
    </div>
  )
}

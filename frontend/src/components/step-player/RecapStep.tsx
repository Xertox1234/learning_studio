import { useCallback, useEffect, useRef, useState } from 'react'
import { FilmTranscript, PlayFilmButton } from '../lesson/FilmParts'
import type { RecapVideo } from '../lesson/LessonFilm'
import { useFilmStart } from '../lesson/useFilmStart'
import { leaveFloatingFilm } from './leaveFloatingFilm'
import QuizQuestion, { QuizExplanation } from './QuizQuestion'
import StepFooter, { type Primary } from './StepFooter'
import { START_DELAY_MS } from './startDelay'
import { useQuiz, type QuizValue } from './useQuiz'

interface Props {
  value: QuizValue
  video: RecapVideo
  /** The question is on the screen. `spoken`: the film led up to it; false when it was skipped or can't be played. */
  onAsked: (spoken: boolean) => void
  /** After a right answer: the film's ending is over, or there is none to play. */
  onOver: () => void
  onChecked?: (correct: boolean) => void
  onNext: () => void
}

/** How long a right answer's mark stays before the film goes on. */
const MARK_MS = 900
/** How long the film takes to fold and unfold (.sp-recap-film in step-player.css), and a little more. */
const FOLD_MS = 500
/** A film set to its stop can report a time just before it. */
const NEARLY = 0.02

/**
 * The lesson's last question, asked by a film. The film plays up to `stop_at` and gives
 * way to the question; a right answer plays its ending. The question can be reached at
 * once from the bottom bar, and stands alone when the film can't be played.
 */
export default function RecapStep({ value, video, onAsked, onOver, onChecked, onNext }: Props) {
  const film = useRef<HTMLVideoElement>(null)
  const question = useRef<HTMLParagraphElement>(null)
  const answers = useRef<HTMLDivElement>(null)
  const proceed = useRef<HTMLButtonElement>(null)
  const { startsItself, needsPress, setNeedsPress, play } = useFilmStart(film, 'polite')
  const [view, setView] = useState<'film' | 'question' | 'ending'>('film')
  // Can't be played, or the learner asked for less motion or data and never started it.
  const [without, setWithout] = useState(false)
  // Read by the film's events, which can come before the page is drawn again.
  const now = useRef({ asked: false, solved: false, started: startsItself, without: false })
  const frame = useRef(0)
  const markTimer = useRef(0)
  const openedAt = useRef(0)
  useEffect(() => {
    openedAt.current = performance.now()
    return () => {
      cancelAnimationFrame(frame.current)
      window.clearTimeout(markTimer.current)
    }
  }, [])

  const goWithout = useCallback(() => {
    now.current.without = true
    setWithout(true)
  }, [])

  const ask = useCallback(
    (spoken: boolean) => {
      if (now.current.asked) return
      now.current.asked = true
      const element = film.current
      if (!now.current.started) goWithout()
      else if (element) {
        leaveFloatingFilm(element)
        element.pause()
        element.currentTime = video.stop_at
      }
      setNeedsPress(false)
      setView('question')
      onAsked(spoken)
    },
    [video.stop_at, goWithout, setNeedsPress, onAsked],
  )

  /** The film never passes its stop before the right answer, played or dragged there. */
  const watch = useCallback(() => {
    const element = film.current
    if (!element || now.current.solved || element.currentTime < video.stop_at - NEARLY) return
    if (!now.current.asked) ask(true)
    else {
      if (!element.paused) element.pause()
      if (element.currentTime > video.stop_at + NEARLY) element.currentTime = video.stop_at
    }
  }, [video.stop_at, ask])

  // timeupdate comes about four times a second, too seldom to stop on a word.
  const watchClosely = useCallback(() => {
    cancelAnimationFrame(frame.current)
    const look = () => {
      watch()
      if (film.current && !film.current.paused && !now.current.solved) frame.current = requestAnimationFrame(look)
    }
    look()
  }, [watch])

  const checked = useCallback(
    (right: boolean) => {
      onChecked?.(right)
      if (!right) return
      now.current.solved = true
      if (now.current.without) return onOver()
      markTimer.current = window.setTimeout(() => {
        const element = film.current
        if (!element) return
        if (element.ended) return onOver() // nothing after the stop, and play() would begin again
        Promise.resolve(element.play()).then(
          () => {
            // The answers go: a learner who was on one of them goes on at Continue.
            if (answers.current?.contains(document.activeElement)) proceed.current?.focus({ preventScroll: true })
            setView('ending')
          },
          // Refused or cut off: the question stays, marked right. Off the page, nobody is listening.
          () => film.current && onOver(),
        )
      }, MARK_MS)
    },
    [onChecked, onOver],
  )

  const quiz = useQuiz(value, { onChecked: checked, onNext, listening: view === 'question' })
  const skip: Primary = {
    label: 'Skip to the question',
    enabled: true,
    run: () => {
      // This button stands where the last card's Continue stood: a double press must not skip.
      if (performance.now() - openedAt.current >= START_DELAY_MS) ask(false)
    },
  }

  // The question takes focus, unless the learner is in the tutor's panel.
  const asking = view === 'question'
  useEffect(() => {
    if (asking && !document.activeElement?.closest('[role="dialog"]')) question.current?.focus({ preventScroll: true })
  }, [asking])

  // A low or zoomed window: once the film has folded or unfolded, what counts now is brought into it.
  useEffect(() => {
    if (view === 'film') return
    const settled = window.setTimeout(() => {
      if (view === 'ending') return film.current?.scrollIntoView?.({ block: 'nearest' })
      answers.current?.scrollIntoView?.({ block: 'nearest' })
      question.current?.scrollIntoView?.({ block: 'nearest' }) // wins when both do not fit
    }, FOLD_MS)
    return () => window.clearTimeout(settled)
  }, [view])

  const solved = quiz.status === 'correct'
  return (
    <>
      <section className={`sp-card sp-film ${without ? 'sp-recap-plain' : ''}`}>
        <h2 className="sr-only">{video.title}</h2>
        {/* The film is dark in every theme, so what stands on it is drawn for the dark one. */}
        <div className="sp-recap pz-vars" data-view={view} data-theme={without ? undefined : 'midnight'}>
          {!without && (
            <div className="sp-recap-film">
              <video
                ref={film}
                // The captions may be on another host (R2), and load only if the film asks this way.
                crossOrigin="anonymous"
                src={video.src}
                poster={video.poster}
                aria-label={video.title}
                // Nothing to press while the question is up.
                aria-hidden={asking || undefined}
                controls={!asking}
                tabIndex={asking ? -1 : 0}
                playsInline
                preload={startsItself ? 'auto' : 'none'}
                onPlay={() => {
                  now.current.started = true
                  setNeedsPress(false)
                  watchClosely()
                }}
                onTimeUpdate={watch}
                onSeeking={watch}
                onEnded={() => (now.current.solved ? onOver() : ask(true))}
                onError={() => {
                  goWithout()
                  if (now.current.solved) {
                    setView('question')
                    onOver()
                  } else ask(false)
                }}
              >
                <track kind="captions" src={video.captions} srcLang="en" label="English" />
              </video>
              {needsPress && <PlayFilmButton onPlay={play} />}
            </div>
          )}
          {asking && (
            <div className="sp-recap-ask" ref={answers}>
              <QuizQuestion quiz={quiz} questionRef={question} />
            </div>
          )}
        </div>
        <div className="sp-recap-words">
          <FilmTranscript paragraphs={solved ? [...video.transcript, ...video.ending_transcript] : video.transcript} />
        </div>
      </section>
      <StepFooter
        status={view === 'film' ? 'reading' : quiz.status}
        explanation={value.explanation ? <QuizExplanation html={value.explanation} /> : null}
        primary={view === 'film' ? skip : quiz.primary}
        primaryButtonRef={proceed}
        detail={video.wrong_hint ? `${video.wrong_hint} Then pick another answer.` : undefined}
      />
    </>
  )
}

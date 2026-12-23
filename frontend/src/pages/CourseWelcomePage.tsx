import { useEffect, useRef, useState } from 'react'
import { Link, Navigate, useLocation, useNavigate, useParams } from 'react-router-dom'
import { CircleAlert } from 'lucide-react'
import WelcomeScreen, { type WelcomeScreenData } from '../components/welcome/WelcomeScreen'
import { welcomeCopy as copy } from '../components/welcome/welcomeCopy'
import { api } from '../utils/api'
import { usePageTitle } from '../utils/usePageTitle'
import { primaryClass, titleClass } from './subscribeStyles'

/** What this page reads of `GET /learning/courses/<slug>/`. */
interface WelcomeCourse {
  title: string
  welcome: WelcomeScreenData[]
  chapters: { title: string }[]
  lessons: { slug: string; lesson_number: number }[]
}

type View =
  | { kind: 'loading' }
  | { kind: 'error'; message: string }
  | { kind: 'ready'; course: WelcomeCourse }

/**
 * How long Start ignores a press after Next brought the last screen. Start takes
 * Next's place, so the second half of a double press would skip that screen.
 */
export const START_DELAY_MS = 500

/** How long Skip and Start wait for the server to remember the welcome. Then the lesson opens anyway. */
export const LEAVE_LIMIT_MS = 5000

const columnClass = 'mx-auto w-full max-w-2xl'
const quietClass =
  'inline-flex min-h-11 items-center rounded-sm text-[15px] font-medium text-muted hover:text-strong ' +
  'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus aria-disabled:cursor-wait'

/** Which screen this is. A picture, not buttons: Back and Next do the moving. */
function StepDots({ index, total }: { index: number; total: number }) {
  return (
    <div role="img" aria-label={copy.step(index + 1, total)} className="flex gap-1.5">
      {Array.from({ length: total }, (_, step) => (
        <span
          key={step}
          className={`h-2 rounded-full ${
            step === index
              ? 'w-6 bg-accent forced-colors:bg-[color:Highlight]'
              : 'w-2 bg-edge-strong forced-colors:bg-[color:CanvasText]'
          }`}
        />
      ))}
    </div>
  )
}

function Welcome({ courseSlug, course }: { courseSlug: string; course: WelcomeCourse }) {
  const navigate = useNavigate()
  const [index, setIndex] = useState(0)
  const [leaving, setLeaving] = useState(false)
  const headingRef = useRef<HTMLHeadingElement>(null)
  const { welcome: screens, chapters, lessons } = course
  const [firstLesson] = lessons
  const last = index === screens.length - 1
  const openingLesson = copy.opening(firstLesson.lesson_number)

  // A new screen starts at its heading, for the keyboard, a screen reader and the
  // scroll position alike. So does the first one, for a learner who came from another
  // page of the app; on a first load, whose key is "default", focus is left alone.
  const cameFromInside = useLocation().key !== 'default'
  const shown = useRef(cameFromInside ? null : index)
  useEffect(() => {
    if (shown.current === index) return
    shown.current = index
    headingRef.current?.focus()
  }, [index])

  const here = useRef(true)
  useEffect(() => {
    here.current = true
    return () => {
      here.current = false
    }
  }, [])

  /** Skip and Start: remember that the welcome was left, then open the first lesson. */
  const leave = async () => {
    if (leaving) return
    setLeaving(true)
    const recorded = api
      .post(`/learning/courses/${courseSlug}/enroll/`, { welcomed: true })
      // Not the learner's problem: the lesson opens. At worst they are offered the welcome again.
      .catch((err) => console.error('Error recording the welcome:', err))
    // Past the limit the request is not cancelled: arriving late, it still enrols the learner.
    // Sending it again on a later visit changes nothing, so the two cannot clash.
    await Promise.race([recorded, new Promise((resolve) => setTimeout(resolve, LEAVE_LIMIT_MS))])
    // The learner may have gone back to another page while that was sent.
    if (!here.current) return
    navigate(`/courses/${courseSlug}/lessons/${firstLesson.slug}`, { replace: true, state: { fromWelcome: true } })
  }

  // When Next brought the last screen; never, in a welcome of one screen.
  const reachedLastAt = useRef(-Infinity)

  /** The main button: Next, and on the last screen Start. */
  const goOn = () => {
    if (leaving) return
    if (last) {
      if (performance.now() - reachedLastAt.current >= START_DELAY_MS) leave()
      return
    }
    if (index + 1 === screens.length - 1) reachedLastAt.current = performance.now()
    setIndex(index + 1)
  }

  const goBack = () => {
    if (!leaving) setIndex(index - 1)
  }

  return (
    <main className="flex min-h-dvh flex-col bg-canvas text-[17px] leading-[27px] text-default">
      <div className={`flex min-h-14.5 flex-wrap items-center justify-between gap-x-4 px-5 pt-3.5 ${columnClass}`}>
        <StepDots index={index} total={screens.length} />
        {/* On the last screen the main button does the same. The row keeps the height it had with Skip. */}
        {!last && (
          <button type="button" onClick={leave} aria-disabled={leaving} className={quietClass}>
            {leaving ? openingLesson : copy.skip(firstLesson.lesson_number)}
          </button>
        )}
      </div>

      <div className={`flex-1 px-6 pt-5 pb-6 ${columnClass}`}>
        {/* The scroll margin brings the row above back into view with the heading. */}
        <h1
          ref={headingRef}
          tabIndex={-1}
          className="mb-3.5 scroll-mt-24 rounded-sm text-[32px] leading-[38px] font-semibold tracking-[-0.02em] break-words text-strong focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
        >
          {screens[index].title}
        </h1>
        <WelcomeScreen screen={screens[index]} chapters={chapters} />
      </div>

      <div className="sticky bottom-0 bg-canvas">
        <div
          className={`flex items-center gap-2 px-5 pt-4 pb-[max(1.5rem,env(safe-area-inset-bottom))] ${columnClass}`}
        >
          {index > 0 && (
            <button type="button" onClick={goBack} aria-disabled={leaving} className={`px-4 ${quietClass}`}>
              {copy.back}
            </button>
          )}
          <button
            type="button"
            onClick={goOn}
            // A held Enter would press again and again, for longer than the delay above.
            onKeyDown={(event) => {
              if (event.key === 'Enter' && event.repeat) event.preventDefault()
            }}
            aria-disabled={leaving}
            // Larger than primaryClass's own size, whatever order the CSS is written in.
            className={`min-h-13! flex-1 text-[17px]! aria-disabled:cursor-wait aria-disabled:opacity-70 ${primaryClass}`}
          >
            {!last ? copy.next : leaving ? openingLesson : copy.start(firstLesson.lesson_number)}
          </button>
        </div>
        {/* On the page before it has words, so a screen reader hears them arrive. */}
        <p role="status" className="sr-only">
          {leaving && openingLesson}
        </p>
      </div>
    </main>
  )
}

function LoadedWelcome({ courseSlug }: { courseSlug: string }) {
  const [view, setView] = useState<View>({ kind: 'loading' })
  let pageTitle: string | undefined
  if (view.kind === 'ready') pageTitle = copy.pageTitle(view.course.title)
  if (view.kind === 'error') pageTitle = copy.errorTitle
  usePageTitle(pageTitle)

  useEffect(() => {
    let current = true
    api
      .get(`/learning/courses/${courseSlug}/`)
      .then((response) => {
        if (current) setView({ kind: 'ready', course: response.data })
      })
      .catch((err) => {
        console.error('Error fetching the welcome:', err)
        if (current) setView({ kind: 'error', message: err.response?.status === 404 ? copy.notFound : copy.error })
      })
    return () => {
      current = false
    }
  }, [courseSlug])

  if (view.kind === 'ready') {
    const { welcome, lessons } = view.course
    // A learner who is not due the welcome may still open it: "How this course works".
    if (welcome.length === 0 || lessons.length === 0) return <Navigate to={`/courses/${courseSlug}`} replace />
    return <Welcome courseSlug={courseSlug} course={view.course} />
  }

  return (
    <main className="min-h-dvh bg-canvas">
      <div className={`space-y-4 px-6 py-10 ${columnClass}`}>
        {view.kind === 'loading' ? (
          <p role="status" className="text-muted">
            {copy.loading}
          </p>
        ) : (
          <>
            <h1 className={titleClass}>{copy.errorTitle}</h1>
            <p role="alert" className="flex items-start gap-2">
              <CircleAlert aria-hidden="true" className="mt-0.5 h-5 w-5 flex-none text-danger" />
              {view.message}
            </p>
            <Link to="/courses" className={primaryClass}>
              {copy.browse}
            </Link>
          </>
        )}
      </div>
    </main>
  )
}

/** A course's welcome, one screen at a time, before its first lesson. */
export default function CourseWelcomePage() {
  const { courseSlug = '' } = useParams()
  return <LoadedWelcome key={courseSlug} courseSlug={courseSlug} />
}

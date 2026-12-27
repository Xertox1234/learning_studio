import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { CircleAlert } from 'lucide-react'
import CourseProgress, { type MyCourse } from '../components/dashboard/CourseProgress'
import { dashboardCopy as copy } from '../components/dashboard/dashboardCopy'
import PracticeCard from '../components/practice/PracticeCard'
import { tourCopy } from '../components/tour/tourCopy'
import { useLessonTour } from '../components/tour/useLessonTour'
import { useAuth } from '../contexts/AuthContext'
import { api } from '../utils/api'
import { usePageTitle } from '../utils/usePageTitle'
import { primaryClass } from './subscribeStyles'

type View = { kind: 'loading' } | { kind: 'error' } | { kind: 'ready'; courses: MyCourse[] }

const linkClass =
  'inline-flex min-h-11 items-center rounded-sm text-accent underline ' +
  'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus'

export default function DashboardPage() {
  usePageTitle(copy.pageTitle)
  const { user } = useAuth()
  const [view, setView] = useState<View>({ kind: 'loading' })
  const [attempt, setAttempt] = useState(0)
  const headingRef = useRef<HTMLHeadingElement>(null)
  const { seen: tourSeen, restart: restartTour } = useLessonTour()
  const [tourRestarted, setTourRestarted] = useState(false)
  const tourStatusRef = useRef<HTMLParagraphElement>(null)

  useEffect(() => {
    let current = true
    api
      .get('/learning/my-courses/')
      .then((response) => {
        if (current) setView({ kind: 'ready', courses: response.data.courses })
      })
      .catch((err) => {
        console.error('Error fetching your courses:', err)
        if (current) setView({ kind: 'error' })
      })
    return () => {
      current = false
    }
  }, [attempt])

  const tryAgain = () => {
    // The button goes away with the error, so give the keyboard a place to be.
    headingRef.current?.focus()
    setView({ kind: 'loading' })
    setAttempt(attempt + 1)
  }

  const showTourAgain = () => {
    // The button goes away once nothing is seen, so the message takes the keyboard's place.
    tourStatusRef.current?.focus()
    setTourRestarted(true)
    restartTour()
  }

  const courses = view.kind === 'ready' ? view.courses : []
  const noCourses = view.kind === 'ready' && courses.length === 0

  return (
    <div className="mx-auto max-w-3xl px-4 py-6 sm:py-10">
      <h1
        ref={headingRef}
        tabIndex={-1}
        className="text-3xl font-bold tracking-tight break-words text-strong focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
      >
        {copy.greeting(user.first_name || user.username)}
      </h1>

      {view.kind === 'loading' && <p role="status" className="mt-2 text-muted">{copy.loading}</p>}

      {view.kind === 'error' && (
        <div className="mt-4 space-y-4">
          <p role="alert" className="flex items-start gap-2">
            <CircleAlert aria-hidden="true" className="mt-0.5 h-5 w-5 flex-none text-danger" />
            {copy.error}
          </p>
          <button type="button" onClick={tryAgain} className={primaryClass}>
            {copy.tryAgain}
          </button>
        </div>
      )}

      {view.kind === 'ready' && <p className="mt-1.5">{noCourses ? copy.noCourses : copy.intro}</p>}

      {courses.length > 0 && <PracticeCard />}

      {courses.length > 0 && (
        <div className="mt-5 space-y-4">
          {courses.map((course) => (
            <CourseProgress key={course.slug} course={course} />
          ))}
        </div>
      )}

      <div className="mt-4 flex flex-wrap items-center justify-between gap-x-6">
        <Link to="/courses" className={noCourses ? primaryClass : linkClass}>
          {copy.explore}
        </Link>
        {tourSeen && tourSeen.length > 0 && (
          <button type="button" onClick={showTourAgain} className={linkClass}>
            {tourCopy.again}
          </button>
        )}
      </div>
      {/* On the page before it has words, so a screen reader hears them arrive. */}
      {tourSeen && (
        <p
          ref={tourStatusRef}
          role="status"
          tabIndex={-1}
          className="focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
        >
          {tourRestarted && tourCopy.againDone}
        </p>
      )}
    </div>
  )
}

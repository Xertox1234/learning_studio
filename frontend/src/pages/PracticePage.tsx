import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { practiceCopy as copy } from '../components/practice/practiceCopy'
import { PRACTICE_URL, skillResults, type PracticeSet } from '../components/practice/practiceSet'
import { lessonCards } from '../components/step-player/lessonCards'
import { saveQuietly } from '../components/step-player/recordFirstTry'
import StepPlayer from '../components/step-player/StepPlayer'
import { tutorAccess } from '../components/step-player/tutorMode'
import { useTutorCharacter } from '../components/tutor/useTutorCharacter'
import { useAuth } from '../contexts/AuthContext'
import { useTheme } from '../contexts/ThemeContext'
import { api } from '../utils/api'
import { usePageTitle } from '../utils/usePageTitle'
import { primaryClass } from './subscribeStyles'

type View = { kind: 'loading' } | { kind: 'error' } | { kind: 'ready'; set: PracticeSet }

const DASHBOARD = '/dashboard'

function Skills({ title, note, names }: { title: string; note: string; names: string[] }) {
  if (names.length === 0) return null
  return (
    <section>
      <h3 className="font-semibold text-strong">{title}</h3>
      <ul className="mt-1 list-disc pl-5">
        {names.map((name) => (
          <li key={name}>{name}</li>
        ))}
      </ul>
      <p className="mt-1 text-sm text-muted">{note}</p>
    </section>
  )
}

/** One practice set in the lesson player. It fills the screen, as a lesson does. */
export default function PracticePage() {
  const [params] = useSearchParams()
  const course = params.get('course')
  // Another course is another set, started afresh.
  return <Practice key={course ?? ''} course={course} />
}

function Practice({ course }: { course: string | null }) {
  usePageTitle(copy.pageTitle)
  const navigate = useNavigate()
  const { user } = useAuth()
  const { theme } = useTheme()
  const [tutorCharacter, setTutorCharacter] = useTutorCharacter()
  const [view, setView] = useState<View>({ kind: 'loading' })
  const [attempt, setAttempt] = useState(0)
  // How each question's first try counts, by card: good is right without help.
  const [good, setGood] = useState<Record<string, boolean>>({})

  useEffect(() => {
    let current = true
    api
      .get(PRACTICE_URL, course ? { params: { course } } : {})
      .then((response: { data: PracticeSet }) => {
        if (current) setView({ kind: 'ready', set: response.data })
      })
      .catch((err: unknown) => {
        console.error('Error fetching practice:', err)
        if (current) setView({ kind: 'error' })
      })
    return () => {
      current = false
    }
  }, [course, attempt])

  const tryAgain = () => {
    setView({ kind: 'loading' })
    setAttempt(attempt + 1)
  }

  const set = view.kind === 'ready' ? view.set : null
  const cards = useMemo(() => lessonCards(set?.cards ?? []), [set])
  const setId = set?.set_id
  const onFirstTry = useCallback(
    (cardKey: string, correct: boolean, helped: boolean) => {
      setGood((all) => ({ ...all, [cardKey]: correct && !helped }))
      saveQuietly(`${PRACTICE_URL}answers/`, { set_id: setId, question: Number(cardKey), correct, helped })
    },
    [setId],
  )

  if (view.kind === 'loading') {
    return (
      <main className="min-h-dvh bg-canvas">
        <div className="container-custom mx-auto max-w-4xl py-8" role="status" aria-label={copy.loading}>
          <div className="h-64 animate-pulse rounded-lg bg-wash" />
        </div>
      </main>
    )
  }

  if (!set?.course || cards.length === 0) {
    const failed = view.kind === 'error'
    return (
      <main className="flex min-h-dvh items-center justify-center bg-canvas p-4 text-center">
        <div className="max-w-md space-y-4">
          <h1 className="text-2xl font-bold text-strong">{failed ? copy.title : copy.nothingDue}</h1>
          <p role={failed ? 'alert' : undefined}>{failed ? copy.error : copy.nothingDueBody}</p>
          <div className="flex flex-wrap items-center justify-center gap-4">
            {failed && (
              <button type="button" className={primaryClass} onClick={tryAgain}>
                {copy.tryAgain}
              </button>
            )}
            <Link to={DASHBOARD} className={failed ? 'text-accent underline' : primaryClass}>
              {copy.dashboard}
            </Link>
          </div>
        </div>
      </main>
    )
  }

  const tutor = tutorAccess(set.course.is_free, user?.can_use_ai)
  const { well, again } = skillResults(set, good)

  return (
    <main>
      <h1 className="sr-only">{copy.title}</h1>
      <StepPlayer
        key={set.set_id}
        practice
        fullScreen
        cards={cards}
        // Practice holds only quizzes and puzzles.
        renderReading={() => null}
        onFirstTry={onFirstTry}
        onExit={() => navigate(DASHBOARD)}
        closing={
          <div className="space-y-5">
            <Skills title={copy.well} note={copy.wellNote} names={well} />
            <Skills title={copy.again} note={copy.againNote} names={again} />
          </div>
        }
        isDark={theme !== 'frost'}
        // The tutor is asked about a practice card on its course's page.
        pageId={set.course.id}
        pointsSettled
        tutorMode={tutor.mode}
        aiUpgrade={tutor.upgrade}
        courseIsFree={set.course.is_free}
        courseTitle={set.course.title}
        lessonTitle={copy.title}
        tutorCharacter={tutorCharacter}
        onTutorCharacterChange={setTutorCharacter}
      />
    </main>
  )
}

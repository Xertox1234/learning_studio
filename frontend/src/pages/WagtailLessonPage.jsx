import React, { useState, useEffect, useMemo, useRef } from 'react'
import { useParams, Link, Navigate, useLocation, useNavigate } from 'react-router-dom'
import {
  ChevronLeft, ChevronRight, Clock, BookOpen, CheckCircle,
  ArrowLeft, Code, FileText, Video, AlertCircle, Info,
  User, Calendar, Target, PlayCircle, Lightbulb, OctagonAlert
} from 'lucide-react'
import { api } from '../utils/api'
import { useAuth } from '../contexts/AuthContext'
import { ReadOnlyCodeBlock, RunButtonCodeEditor } from '../components/code-editor'
import StepPlayer from '../components/step-player/StepPlayer'
import { lessonCards } from '../components/step-player/lessonCards'
import { PRACTICE_URL, practiceHref } from '../components/practice/practiceSet'
import { recordFirstTry } from '../components/step-player/recordFirstTry'
import { useLessonPosition } from '../components/step-player/useLessonPosition'
import { tutorAccess } from '../components/step-player/tutorMode'
import { useLessonTour } from '../components/tour/useLessonTour'
import { useRecordedVoice } from '../components/step-player/useRecordedVoice'
import { useTutorCharacter } from '../components/tutor/useTutorCharacter'
import { useTheme } from '../contexts/ThemeContext'
import ConfettiCelebration from '../components/common/ConfettiCelebration'
import ChapterComplete from '../components/lesson/ChapterComplete'
import ChapterIntro from '../components/lesson/ChapterIntro'
import FilmDialog from '../components/lesson/FilmDialog'
import { pointsText } from '../utils/points'
import { sanitizeHTML, sanitizeURL } from '../utils/sanitize'
import clsx from 'clsx'
import { usePageTitle } from '../utils/usePageTitle'

// Content Block Components
function TextBlock({ content }) {
  return (
    <div
      className="lesson-text mb-6"
      dangerouslySetInnerHTML={{ __html: sanitizeHTML(content, { mode: 'rich' }) }}
    />
  )
}

function HeadingBlock({ content }) {
  return (
    <h2 className="text-2xl font-bold mb-4 mt-8">{content}</h2>
  )
}

function CodeExampleBlock({ content }) {
  const { title, language, code, explanation } = content
  
  return (
    <div className="bg-panel border border-edge rounded-lg p-6 mb-6">
      {title && (
        <div className="flex items-center space-x-2 mb-4">
          <Code className="h-5 w-5 text-accent" />
          <h3 className="text-lg font-semibold">{title}</h3>
        </div>
      )}
      
      <div className="mb-4">
        <ReadOnlyCodeBlock
          code={code}
          language={language}
          showLineNumbers={true}
        />
      </div>
      
      {explanation && (
        <div
          className="lesson-text text-sm"
          dangerouslySetInnerHTML={{ __html: sanitizeHTML(explanation, { mode: 'rich' }) }}
        />
      )}
    </div>
  )
}

function VideoBlock({ content }) {
  const { title, video_url, description } = content
  const videoHref = sanitizeURL(video_url)
  
  return (
    <div className="bg-panel border border-edge rounded-lg p-6 mb-6">
      {title && (
        <div className="flex items-center space-x-2 mb-4">
          <Video className="h-5 w-5 text-accent" />
          <h3 className="text-lg font-semibold">{title}</h3>
        </div>
      )}
      
      <div className="aspect-video bg-wash rounded-lg flex items-center justify-center mb-4">
        <div className="text-center">
          <PlayCircle className="h-16 w-16 text-muted mx-auto mb-2" />
          <p className="text-muted">Video Player</p>
          {videoHref && (
            <a
              href={videoHref}
              target="_blank"
              rel="noopener noreferrer"
              className="text-accent hover:underline text-sm mt-2 inline-block"
            >
              Watch Video →
            </a>
          )}
        </div>
      </div>
      
      {description && (
        <div
          className="lesson-text text-sm"
          dangerouslySetInnerHTML={{ __html: sanitizeHTML(description, { mode: 'rich' }) }}
        />
      )}
    </div>
  )
}

// DESIGN.md, Reading: info and tip take the accent; warning and danger a red ring and icon, never a red fill.
const CALLOUTS = {
  info: { label: 'Info', Icon: Info, box: 'border-accent bg-info-wash', icon: 'text-accent' },
  tip: { label: 'Tip', Icon: Lightbulb, box: 'border-accent bg-info-wash', icon: 'text-accent' },
  warning: { label: 'Warning', Icon: AlertCircle, box: 'border-danger bg-wash', icon: 'text-danger' },
  danger: { label: 'Danger', Icon: OctagonAlert, box: 'border-danger bg-wash', icon: 'text-danger' }
}

function CalloutBlock({ content }) {
  const { type, title, text } = content
  const { label, Icon, box, icon } = CALLOUTS[type] ?? CALLOUTS.info

  return (
    <div className={clsx('border rounded-lg p-4 mb-6 text-default', box)}>
      <div className="flex items-start space-x-3">
        <Icon className={clsx('h-5 w-5 shrink-0', icon)} aria-hidden="true" />
        <div className="relative min-w-0 flex-1">
          <span className="sr-only">{label}</span>
          {title && <h4 className="font-semibold mb-2 text-strong">{title}</h4>}
          <div
            className="lesson-text text-sm"
            dangerouslySetInnerHTML={{ __html: sanitizeHTML(text, { mode: 'rich' }) }}
          />
        </div>
      </div>
    </div>
  )
}

function RunnableCodeExampleBlock({ content }) {
  const { title, language, code, mock_output, ai_explanation } = content
  
  return (
    <div className="bg-panel border border-edge rounded-lg p-6 mb-6">
      {title && (
        <div className="flex items-center space-x-2 mb-4">
          <PlayCircle className="h-5 w-5 text-accent" />
          <h3 className="text-lg font-semibold">{title}</h3>
        </div>
      )}
      
      <div className="mb-4">
        <RunButtonCodeEditor
          code={code}
          language={language}
          title={title}
          mockOutput={mock_output}
          aiExplanation={ai_explanation}
          showLineNumbers={true}
        />
      </div>
    </div>
  )
}

function InteractiveExerciseBlock({ content }) {
  const { title, instructions, starter_code, hints } = content
  
  return (
    <div className="bg-panel border border-edge rounded-lg p-6 mb-6">
      <div className="flex items-center space-x-2 mb-4">
        <Target className="h-5 w-5 text-accent" />
        <h3 className="text-lg font-semibold">{title}</h3>
      </div>
      
      <div
        className="lesson-text mb-4"
        dangerouslySetInnerHTML={{ __html: sanitizeHTML(instructions, { mode: 'rich' }) }}
      />
      
      {starter_code && (
        <div className="mb-4">
          <h4 className="font-medium mb-2">Starter Code:</h4>
          <ReadOnlyCodeBlock
            code={starter_code}
            language="python"
            showLineNumbers={true}
          />
        </div>
      )}
      
      <button className="btn-primary">
        Start Exercise
      </button>
      
      {hints && hints.length > 0 && (
        <div className="mt-4 pt-4 border-t border-edge">
          <details className="group">
            <summary className="cursor-pointer font-medium text-muted hover:text-strong">
              View Hints ({hints.length})
            </summary>
            <div className="mt-3 space-y-2">
              {hints.map((hint, index) => (
                <div key={index} className="text-sm text-muted bg-wash p-3 rounded-sm">
                  <strong>Hint {index + 1}:</strong> {hint}
                </div>
              ))}
            </div>
          </details>
        </div>
      )}
    </div>
  )
}

// Renders the blocks of one reading card. Quiz and puzzle blocks never reach it:
// lessonCards gives them cards of their own in the step player.
function LessonContent({ content }) {
  if (!content || content.length === 0) {
    return (
      <div className="text-center py-12">
        <BookOpen className="h-16 w-16 text-muted mx-auto mb-4" />
        <h3 className="text-lg font-medium mb-2">Content Coming Soon</h3>
        <p className="text-muted">This lesson content is being developed.</p>
      </div>
    )
  }
  
  return (
    <div className="space-y-6">
      {content.map((block, index) => {
        switch (block.type) {
          case 'text':
            return <TextBlock key={index} content={block.value} />
          case 'heading':
            return <HeadingBlock key={index} content={block.value} />
          case 'code_example':
            return <CodeExampleBlock key={index} content={block.value} />
          case 'runnable_code_example':
            return <RunnableCodeExampleBlock key={index} content={block.value} />
          case 'interactive_exercise':
            return <InteractiveExerciseBlock key={index} content={block.value} />
          case 'video':
            return <VideoBlock key={index} content={block.value} />
          case 'callout':
            return <CalloutBlock key={index} content={block.value} />
          default:
            return (
              <div key={index} className="bg-wash p-4 rounded-lg">
                <p className="text-sm text-muted">
                  Unsupported content type: {block.type}
                </p>
              </div>
            )
        }
      })}
    </div>
  )
}

export default function WagtailLessonPage() {
  const { courseSlug, lessonSlug } = useParams()
  const navigate = useNavigate()
  const location = useLocation()
  const { user, isAuthenticated, loading: authLoading } = useAuth()
  const [lesson, setLesson] = useState(null)
  usePageTitle(lesson?.title)
  // The slug of the lesson this learner has finished, so the flag resets with the lesson.
  const [completedSlug, setCompletedSlug] = useState(null)
  const completed = lesson !== null && completedSlug === lesson.slug
  // The points earned on the finished lesson: { earned, possible }, kept with its slug.
  const [score, setScore] = useState(null)
  const points = lesson !== null && score?.slug === lesson.slug ? score.points : null
  // What tutor help left each card worth on an earlier visit: { slug, byCard }.
  const [worth, setWorth] = useState(null)
  const cardPoints = lesson !== null && worth?.slug === lesson.slug ? worth.byCard : undefined
  // The lesson whose progress has been read; until then, whether help costs points is unknown.
  const [progressSlug, setProgressSlug] = useState(null)
  const pointsSettled = completed ? true : lesson !== null && progressSlug === lesson.slug ? false : null
  // Which tutor this learner gets here: the AI, or the card's own hints.
  const tutor = tutorAccess(lesson?.course_is_free, user?.can_use_ai)
  // The lesson the learner reached the end of, and the one whose progress failed to save.
  const [finishedSlug, setFinishedSlug] = useState(null)
  const [saveFailedSlug, setSaveFailedSlug] = useState(null)
  const finished = lesson !== null && finishedSlug === lesson.slug
  const saveFailed = lesson !== null && saveFailedSlug === lesson.slug
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const latestRequest = useRef(0)
  // The end screen to show over the finished lesson, kept with its slug so it
  // goes when the learner moves to another lesson: { slug, kind: 'chapter' | 'course' }.
  const [endScreen, setEndScreen] = useState(null)
  const shownEnd = lesson !== null && endScreen?.slug === lesson.slug ? endScreen.kind : null
  // The lesson after whose end there is something to practise: the chapter screen offers it.
  const [practiceSlug, setPracticeSlug] = useState(null)
  // The chapter's film, opened from an end screen: the slug of the lesson it is open over.
  const [filmSlug, setFilmSlug] = useState(null)
  const chapterFilm = lesson?.chapter?.end_video ?? null
  const filmOpen = chapterFilm !== null && filmSlug === lesson.slug
  const watchFilm = chapterFilm ? () => setFilmSlug(lesson.slug) : undefined
  const { theme } = useTheme()
  const [tutorCharacter, setTutorCharacter] = useTutorCharacter()
  const lessonTour = useLessonTour()
  // A tutor without words of his own for this lesson stays in the footer, silent.
  const voice = useRecordedVoice(
    courseSlug,
    lessonSlug,
    tutorCharacter,
    lesson?.slug === lessonSlug && lesson.talking_tutors?.includes(tutorCharacter) === true,
  )
  const cards = useMemo(() => lessonCards(lesson?.content ?? []), [lesson])
  const position = useLessonPosition({ lesson, courseSlug, cards, isAuthenticated, authLoading })

  useEffect(() => {
    fetchLesson()
  }, [courseSlug, lessonSlug])

  // Whether this learner finished the lesson before. Visitors have no progress.
  useEffect(() => {
    if (!lesson || !isAuthenticated) return
    let current = true
    api
      .get(`/learning/courses/${courseSlug}/lessons/${lesson.slug}/progress/`)
      .then((response) => {
        if (!current) return
        setProgressSlug(lesson.slug)
        if (response.data.card_points) setWorth({ slug: lesson.slug, byCard: response.data.card_points })
        if (!response.data.completed) return
        setCompletedSlug(lesson.slug)
        if (response.data.points) setScore({ slug: lesson.slug, points: response.data.points })
      })
      .catch((err) => console.error('Error fetching lesson progress:', err))
    return () => {
      current = false
    }
  }, [lesson, isAuthenticated, courseSlug])

  const fetchLesson = async () => {
    // Only the newest request may change the page: an older answer can arrive late.
    const request = ++latestRequest.current
    try {
      setLoading(true)
      const response = await api.get(`/learning/courses/${courseSlug}/lessons/${lessonSlug}/`)
      if (request !== latestRequest.current) return
      const lessonData = response.data
      setLesson(lessonData)
      setError(null)
    } catch (err) {
      if (request !== latestRequest.current) return
      console.error('Error fetching lesson:', err)
      console.error('Error details:', {
        status: err.response?.status,
        statusText: err.response?.statusText,
        data: err.response?.data,
        message: err.message
      })
      
      if (err.response?.status === 404) {
        setError('Lesson not found.')
      } else if (err.response?.status === 403) {
        setError('You need to be enrolled in this course to access this lesson.')
      } else {
        setError(`Failed to load lesson: ${err.message}. Please try again later.`)
      }
    } finally {
      if (request === latestRequest.current) setLoading(false)
    }
  }

  const closeEndScreen = () => setEndScreen(null)

  // The learner reached the end of the step player. Every quiz and puzzle had to be
  // answered correctly to get there, the lesson's final quiz included, so this is
  // when the lesson counts as finished; recording it also enrols the learner in
  // the course. Finishing a chapter's quiz also shows the chapter screen, or the
  // course screen after the last chapter; any other lesson shows neither.
  const handleLessonFinished = () => {
    if (!lesson) return
    const chapter = lesson.chapter
    if (chapter?.is_quiz) {
      const kind = chapter.is_last ? 'course' : 'chapter'
      const slug = lesson.slug
      // A moment on the finished screen first.
      setTimeout(() => setEndScreen({ slug, kind }), 1000)
    }
    setFinishedSlug(lesson.slug)
    if (isAuthenticated) saveProgress()
    else position.onFinished()
  }

  // Asked once the lesson counts as finished, so its own skills are among them.
  const offerPractice = (slug) => {
    api
      .get(PRACTICE_URL, { params: { course: courseSlug } })
      .then((response) => {
        if (response.data?.cards?.length > 0) setPracticeSlug(slug)
      })
      .catch((err) => console.error('Error fetching practice:', err))
  }

  const saveProgress = () => {
    const slug = lesson.slug
    setSaveFailedSlug(null)
    api
      .post(`/learning/courses/${courseSlug}/lessons/${slug}/complete/`)
      .then((response) => {
        setCompletedSlug(slug)
        if (response.data?.points) setScore({ slug, points: response.data.points })
        position.onFinished()
        if (lesson.chapter?.is_quiz && !lesson.chapter.is_last) offerPractice(slug)
      })
      .catch((err) => {
        console.error('Error recording lesson progress:', err)
        setSaveFailedSlug(slug)
      })
  }

  // This page has no site header or footer around it, so it brings its own
  // <main> and background.
  if (loading) {
    return (
      <main className="min-h-dvh bg-canvas">
        <div className="container-custom py-8 animate-pulse max-w-4xl mx-auto" role="status" aria-label="Loading lesson">
          <div className="h-6 bg-wash rounded-sm w-32 mb-4"></div>
          <div className="h-8 bg-wash rounded-sm w-3/4 mb-4"></div>
          <div className="h-4 bg-wash rounded-sm w-1/2 mb-8"></div>
          <div className="space-y-6">
            {[...Array(5)].map((_, i) => (
              <div key={i} className="h-32 bg-wash rounded-sm"></div>
            ))}
          </div>
        </div>
      </main>
    )
  }

  if (error) {
    return (
      <main className="min-h-dvh bg-canvas">
        <div className="container-custom py-8 max-w-4xl mx-auto text-center">
          <AlertCircle className="h-16 w-16 text-muted mx-auto mb-4" />
          <h1 className="text-2xl font-bold mb-2">Error Loading Lesson</h1>
          <p className="text-muted mb-6">{error}</p>
          <Link to={`/courses/${courseSlug}`} className="btn-primary">
            Back to Course
          </Link>
        </div>
      </main>
    )
  }

  const courseUrl = `/courses/${courseSlug}`

  // A new learner sees the course's welcome before its first lesson. Not when they
  // have just left it: recording that may have failed, and the lesson opens all the
  // same. Nor while the next lesson loads, when `lesson` is still the first one.
  if (lesson.welcome_due && lesson.slug === lessonSlug && !location.state?.fromWelcome) {
    return <Navigate to={`${courseUrl}/welcome`} replace />
  }

  // Before a chapter's first lesson: what the chapter covers.
  const chapterIntro = lesson.chapter?.is_first ? (
    <ChapterIntro
      number={lesson.chapter.number}
      title={lesson.chapter.title}
      description={lesson.chapter.description}
      skills={lesson.chapter.skills}
    />
  ) : undefined

  // The lesson's opening card: what this lesson is. The page's real heading is the
  // hidden <h1> below, so the title here is not announced twice.
  const opening = (
    <div className="space-y-6">
      <div>
        <p className="text-sm text-muted mb-2">
          <Link to={courseUrl} className="hover:text-accent transition-colors">
            {lesson.course.title}
          </Link>
          <span aria-hidden="true"> · </span>
          Lesson {lesson.lesson_number}
        </p>
        {lesson.chapter && (
          <p className="text-sm font-medium text-accent mb-1">
            {`Chapter ${lesson.chapter.number} · ${lesson.chapter.title}`}
          </p>
        )}
        <p className="text-3xl font-bold text-strong" aria-hidden="true">
          {lesson.title}
        </p>
        {lesson.estimated_duration && (
          <div className="flex items-center space-x-2 text-muted mt-2">
            <Clock className="h-4 w-4" aria-hidden="true" />
            <span>{lesson.estimated_duration}</span>
          </div>
        )}
        {completed && (
          <div className="flex items-center space-x-2 text-success mt-2 font-medium">
            <CheckCircle className="h-4 w-4" aria-hidden="true" />
            <span>
              Completed
              {points && points.possible > 0 ? `, ${pointsText(points, lesson.course_is_free)}` : ''}
            </span>
          </div>
        )}
      </div>

      {lesson.intro && (
        <div
          className="lesson-text text-muted"
          dangerouslySetInnerHTML={{ __html: sanitizeHTML(lesson.intro, { mode: 'rich' }) }}
        />
      )}

      {lesson.objectives && lesson.objectives.length > 0 && (
        <div className="bg-panel border border-edge rounded-lg p-6">
          <h2 className="text-xl font-semibold mb-4 flex items-center space-x-2">
            <Target className="h-5 w-5" aria-hidden="true" />
            <span>Learning Objectives</span>
          </h2>
          <ul className="space-y-2">
            {lesson.objectives.map((objective, index) => (
              <li key={index} className="flex items-start space-x-2">
                <CheckCircle className="h-5 w-5 text-success mt-0.5 shrink-0" aria-hidden="true" />
                <span>{objective}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  )

  // On the completion screen: whether the lesson was saved, where to go next,
  // and the lesson's further reading.
  const closing = (
    <div className="space-y-6">
      <div className="text-center space-y-2">
        {/* Not beside "Couldn't save": the two together read as a contradiction. */}
        {completed && !saveFailed && (
          <div className="flex items-center justify-center space-x-2 text-success font-medium">
            <CheckCircle className="h-4 w-4" aria-hidden="true" />
            <span>Completed</span>
          </div>
        )}
        {completed && !saveFailed && points && points.possible > 0 && (
          <p className="text-strong font-semibold">
            You earned {pointsText(points, lesson.course_is_free)}.
          </p>
        )}
        {saveFailed && (
          <p role="alert" className="text-sm text-danger">
            Couldn&apos;t save your progress.{' '}
            <button type="button" onClick={saveProgress} className="underline font-medium">
              Try again
            </button>
          </p>
        )}
        {finished && !isAuthenticated && (
          <p className="text-sm text-muted">
            <Link to="/login" className="text-accent underline font-medium">Sign in</Link> to save your progress.
          </p>
        )}
      </div>

      {(lesson.navigation?.previous || lesson.navigation?.next) && (
        <nav aria-label="Other lessons" className="flex flex-wrap justify-center gap-3">
          {lesson.navigation?.previous && (
            <Link
              to={`${courseUrl}/lessons/${lesson.navigation.previous.slug}`}
              className="btn-secondary flex items-center space-x-2"
            >
              <ChevronLeft className="h-4 w-4" aria-hidden="true" />
              <span>Previous: {lesson.navigation.previous.title}</span>
            </Link>
          )}
          {lesson.navigation?.next && (
            <Link
              to={`${courseUrl}/lessons/${lesson.navigation.next.slug}`}
              className="btn-primary flex items-center space-x-2"
            >
              <span>Next: {lesson.navigation.next.title}</span>
              <ChevronRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          )}
        </nav>
      )}

      {lesson.resources && lesson.resources.length > 0 && (
        <div className="bg-panel border border-edge rounded-lg p-6">
          <h2 className="text-xl font-semibold mb-4 flex items-center space-x-2">
            <FileText className="h-5 w-5" aria-hidden="true" />
            <span>Additional Resources</span>
          </h2>
          <div className="space-y-3">
            {lesson.resources.map((resource, index) => (
              <div key={index} className="flex items-start space-x-3">
                <div className="text-2xl" aria-hidden="true">
                  {resource.type === 'video' ? '🎥' :
                   resource.type === 'documentation' ? '📚' :
                   resource.type === 'article' ? '📄' : '🔗'}
                </div>
                <div>
                  {sanitizeURL(resource.url) ? (
                    <a
                      href={sanitizeURL(resource.url)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="font-medium text-accent hover:underline"
                    >
                      {resource.title}
                    </a>
                  ) : (
                    <span className="font-medium">{resource.title}</span>
                  )}
                  {resource.description && (
                    <p className="text-sm text-muted mt-1">{resource.description}</p>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  )

  return (
    <main>
      <h1 className="sr-only">{lesson.title}</h1>
      {position.ready ? (
        <StepPlayer
          // A new lesson starts again: at the card the learner left, else its first card.
          key={lesson.slug}
          fullScreen
          chapterIntro={chapterIntro}
          opening={opening}
          introVideo={lesson.intro_video}
          recapVideo={lesson.recap_video}
          closing={closing}
          cards={cards}
          initialIndex={position.initialIndex}
          onIndexChange={position.onIndexChange}
          // Practice is built on these; a visitor has no account to keep them in.
          onFirstTry={
            isAuthenticated
              ? (cardKey, correct, hinted) => recordFirstTry(courseSlug, lesson.slug, { cardKey, correct, hinted })
              : undefined
          }
          progressSaved={position.saved}
          renderReading={(blocks) => <LessonContent content={blocks} />}
          onExit={() => navigate(courseUrl)}
          onComplete={handleLessonFinished}
          // The end was reached, but this is not a completion: forget the
          // saved card so the learner is not resumed at the finish forever.
          onBrokenFinished={position.onFinished}
          isDark={theme !== 'frost'}
          pageId={lesson.id}
          pointsSettled={pointsSettled}
          cardPoints={cardPoints}
          // Not known yet counts as AI; the server decides each answer's mode anyway.
          tutorMode={tutor.mode}
          aiUpgrade={tutor.upgrade}
          courseIsFree={lesson.course_is_free}
          courseTitle={lesson.course?.title}
          lessonTitle={lesson.title}
          tutorCharacter={tutorCharacter}
          onTutorCharacterChange={setTutorCharacter}
          voice={voice}
          tour={lessonTour.seen ? { seen: lessonTour.seen, onSeen: lessonTour.markSeen } : undefined}
        />
      ) : (
        // Shown while a signed-in learner's saved card loads; styled like the page's own loading state.
        <div className="min-h-dvh bg-canvas">
          <div className="container-custom py-8 max-w-4xl mx-auto" role="status" aria-label="Loading the lesson">
            <div className="h-64 bg-wash rounded-lg animate-pulse" />
          </div>
        </div>
      )}

      {lesson.chapter && (
        <ChapterComplete
          // Makes way for the film and comes back after it, with the way on.
          open={shownEnd === 'chapter' && !filmOpen}
          onWatchFilm={watchFilm}
          chapterNumber={lesson.chapter.number}
          chapterTitle={lesson.chapter.title}
          skills={lesson.chapter.skills ?? []}
          nextHref={lesson.navigation?.next ? `${courseUrl}/lessons/${lesson.navigation.next.slug}` : null}
          practiceHref={practiceSlug === lesson.slug ? practiceHref(courseSlug) : null}
          onClose={closeEndScreen}
        />
      )}

      {/* Course Completion Confetti */}
      <ConfettiCelebration
        isVisible={shownEnd === 'course'}
        onComplete={closeEndScreen}
        title="🎓 Course Complete!"
        message={`Congratulations! You've completed the ${lesson.course.title} course!`}
        type="course"
        autoHide={false}
        onWatchFilm={watchFilm}
      />

      {filmOpen && <FilmDialog video={chapterFilm} onClose={() => setFilmSlug(null)} />}
    </main>
  )
}

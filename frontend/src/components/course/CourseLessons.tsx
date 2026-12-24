import { Link } from 'react-router-dom'
import { CheckCircle } from 'lucide-react'
import clsx from 'clsx'

export interface CourseLesson {
  slug: string
  title: string
  lesson_number: number
  completed: boolean
}

export interface CourseSkill {
  slug: string
  name: string
}

export interface CourseChapter {
  id: number
  title: string
  description: string
  skills: CourseSkill[]
  lessons: string[]
  quiz_lesson: string | null
  quiz_done: boolean
}

interface CourseLessonsProps {
  courseSlug: string
  lessons: CourseLesson[]
  chapters: CourseChapter[]
  nextLesson: string | null
}

interface LessonListProps {
  courseSlug: string
  lessons: CourseLesson[]
  nextLesson: string | null
}

function LessonList({ courseSlug, lessons, nextLesson }: LessonListProps) {
  return (
    <ol className="space-y-2">
      {lessons.map((lesson) => {
        const isNext = lesson.slug === nextLesson
        return (
          <li key={lesson.slug}>
            <Link
              to={`/courses/${courseSlug}/lessons/${lesson.slug}`}
              aria-current={isNext ? 'step' : undefined}
              className={clsx(
                'flex min-h-11 items-center justify-between gap-3 rounded-lg border p-3 transition-colors hover:bg-wash/30',
                isNext ? 'border-edge-strong bg-wash/30' : 'border-edge',
              )}
            >
              <span className="flex items-center gap-3">
                <span
                  className={clsx(
                    'flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-sm font-medium',
                    lesson.completed ? 'bg-success-wash text-success' : 'bg-wash text-accent',
                  )}
                  aria-hidden="true"
                >
                  {lesson.lesson_number}
                </span>
                <span className="font-medium text-strong">{lesson.title}</span>
              </span>
              {lesson.completed ? (
                <span className="flex shrink-0 items-center gap-1 text-sm text-success">
                  <CheckCircle className="h-4 w-4" aria-hidden="true" />
                  <span>Done</span>
                </span>
              ) : isNext ? (
                <span className="shrink-0 rounded-full bg-info-wash px-2 py-0.5 text-xs font-medium text-accent">
                  Next up
                </span>
              ) : null}
            </Link>
          </li>
        )
      })}
    </ol>
  )
}

/** The course's lessons, grouped by chapter when it has chapters. Every lesson is open. */
export default function CourseLessons({ courseSlug, lessons, chapters, nextLesson }: CourseLessonsProps) {
  if (chapters.length === 0) {
    return <LessonList courseSlug={courseSlug} lessons={lessons} nextLesson={nextLesson} />
  }

  const bySlug = new Map(lessons.map((lesson) => [lesson.slug, lesson]))
  const inChapter = new Set(chapters.flatMap((chapter) => chapter.lessons))
  const others = lessons.filter((lesson) => !inChapter.has(lesson.slug))

  return (
    <div className="space-y-6">
      {chapters.map((chapter, index) => {
        const chapterLessons = chapter.lessons
          .map((slug) => bySlug.get(slug))
          .filter((lesson): lesson is CourseLesson => lesson !== undefined)
        return (
          <section key={chapter.id} className="space-y-4 rounded-lg border border-edge p-6">
            <div className="space-y-2">
              <h3 className="text-xl font-semibold">
                Chapter {index + 1}: {chapter.title}
              </h3>
              {chapter.description && <p className="text-muted">{chapter.description}</p>}
              {chapter.skills.length > 0 && (
                <ul aria-label="Skills" className="flex flex-wrap gap-2">
                  {chapter.skills.map((skill) => (
                    <li key={skill.slug} className="rounded-full bg-wash px-2 py-0.5 text-xs text-strong">
                      {skill.name}
                    </li>
                  ))}
                </ul>
              )}
            </div>
            {chapterLessons.length > 0 ? (
              <LessonList courseSlug={courseSlug} lessons={chapterLessons} nextLesson={nextLesson} />
            ) : (
              <p className="text-sm text-muted">No lessons in this chapter yet.</p>
            )}
            {chapter.quiz_done && (
              <p className="flex items-center gap-1 text-sm text-success">
                <CheckCircle className="h-4 w-4" aria-hidden="true" />
                <span>Chapter quiz done</span>
              </p>
            )}
          </section>
        )
      })}
      {others.length > 0 && (
        <section className="space-y-4 rounded-lg border border-edge p-6">
          <h3 className="text-xl font-semibold">Other lessons</h3>
          <LessonList courseSlug={courseSlug} lessons={others} nextLesson={nextLesson} />
        </section>
      )}
    </div>
  )
}

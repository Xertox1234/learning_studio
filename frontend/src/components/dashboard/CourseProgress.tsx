import { useId, useState } from 'react'
import { Link } from 'react-router-dom'
import { Check } from 'lucide-react'
import { panelClass, primaryClass } from '../../pages/subscribeStyles'
import { pointsText } from '../../utils/points'
import { dashboardCopy as copy } from './dashboardCopy'

interface MyChapter {
  number: number
  title: string
  lessons_done: number
  lesson_count: number
  quiz_done: boolean
}

/** One course of `GET /learning/my-courses/`. */
export interface MyCourse {
  slug: string
  title: string
  is_free: boolean
  lessons_done: number
  lesson_count: number
  points: { earned: number; possible: number }
  next_lesson: { slug: string; title: string } | null
  /** A chapter still has no published quiz, so the course is not finished being written. */
  more_to_come: boolean
  chapters: MyChapter[]
  skills: string[]
}

const FOLDED = 3

/**
 * The chapter the learner is in and its neighbours. Chapters' lessons follow
 * one another, so the next lesson is in the first chapter with one left. With
 * none left it is the last chapter that has lessons.
 */
function nearbyChapters(chapters: MyChapter[]): MyChapter[] {
  const unfinished = chapters.findIndex((chapter) => chapter.lessons_done < chapter.lesson_count)
  const current = unfinished >= 0 ? unfinished : chapters.map((chapter) => chapter.lesson_count > 0).lastIndexOf(true)
  const start = Math.max(0, Math.min(current - 1, chapters.length - FOLDED))
  return chapters.slice(start, start + FOLDED)
}

function chapterStatus({ lessons_done, lesson_count, quiz_done }: MyChapter): string {
  if (lesson_count === 0) return copy.noLessons
  if (lessons_done === 0) return copy.notStarted
  return copy.chapterDone(lessons_done, lesson_count, quiz_done)
}

function Chapters({ chapters, titleId }: { chapters: MyChapter[]; titleId: string }) {
  const listId = useId()
  const toggleId = useId()
  const [showAll, setShowAll] = useState(false)
  const shown = showAll ? chapters : nearbyChapters(chapters)

  return (
    <div>
      {/* The role is not redundant: Safari drops a list's meaning when it has no markers. */}
      <ul role="list" id={listId} aria-label={copy.chapters}>
        {shown.map((chapter) => (
          // On a narrow screen the status wraps under a long title.
          <li key={chapter.number} className="flex flex-wrap items-center gap-x-3 border-b border-edge py-3">
            <span className="min-w-0 flex-1 basis-32 font-medium break-words text-strong">
              {chapter.number}. {chapter.title}
            </span>
            <span className="flex items-center gap-2 text-[15px] text-muted">
              <span>{chapterStatus(chapter)}</span>
              {chapter.quiz_done && <Check className="h-4 w-4 flex-none text-success" aria-hidden="true" />}
            </span>
          </li>
        ))}
      </ul>
      {chapters.length > FOLDED && (
        <button
          id={toggleId}
          type="button"
          // Named with its course, like the links: two courses may both have this button.
          aria-labelledby={`${toggleId} ${titleId}`}
          aria-expanded={showAll}
          aria-controls={listId}
          onClick={() => setShowAll(!showAll)}
          className="mt-1 inline-flex min-h-11 items-center rounded-sm text-[15px] text-accent underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
        >
          {showAll ? copy.showFewerChapters : copy.showAllChapters(chapters.length)}
        </button>
      )}
    </div>
  )
}

/** One course on the Dashboard: how far the learner is, and the way on. */
export default function CourseProgress({ course }: { course: MyCourse }) {
  const id = useId()
  const titleId = `${id}-title`
  const actionId = `${id}-action`
  const { lessons_done: done, lesson_count: total, next_lesson: next, points, skills } = course
  const courseUrl = `/courses/${course.slug}`

  let note = course.more_to_come ? copy.allDoneSoFar : copy.allDone
  let action = copy.review
  if (total === 0) {
    note = copy.noLessons
    action = copy.openCourse
  } else if (next) {
    note = copy.nextLesson
    action = copy.continue
  }

  return (
    <section aria-labelledby={titleId} className={`space-y-4 ${panelClass}`}>
      <h2 id={titleId} className="text-xl font-semibold break-words text-strong">
        {course.title}
      </h2>

      {total > 0 && (
        <div>
          <div className="flex flex-wrap justify-between gap-x-3 text-[15px]">
            <span className="font-semibold text-strong">{copy.lessonsDone(done, total)}</span>
            {points.possible > 0 && <span>{pointsText(points, course.is_free)}</span>}
          </div>
          <div
            role="progressbar"
            aria-label={copy.progress}
            aria-valuemin={0}
            aria-valuemax={total}
            aria-valuenow={done}
            aria-valuetext={copy.lessonsDone(done, total)}
            className="mt-1.5 h-2 overflow-hidden rounded-full bg-wash-strong forced-colors:border forced-colors:border-[color:CanvasText]"
          >
            <div className="h-full rounded-full bg-accent forced-colors:bg-[color:Highlight]" style={{ width: `${(done / total) * 100}%` }} />
          </div>
        </div>
      )}

      <div className="space-y-2.5 rounded-xl bg-info-wash p-4">
        <p className="text-[15px]">{note}</p>
        {next && <p className="text-[17px] font-semibold break-words text-strong">{next.title}</p>}
        {/* Named with its course, so several "Continue" links can be told apart. */}
        <Link
          id={actionId}
          to={next ? `${courseUrl}/lessons/${next.slug}` : courseUrl}
          aria-labelledby={`${actionId} ${titleId}`}
          className={`w-full sm:w-auto ${primaryClass}`}
        >
          {action}
        </Link>
      </div>

      {total > 0 && course.chapters.length > 0 && <Chapters chapters={course.chapters} titleId={titleId} />}

      {skills.length > 0 && (
        <div>
          <h3 id={`${id}-skills`} className="font-semibold text-strong">
            {copy.skills}
          </h3>
          <ul role="list" aria-labelledby={`${id}-skills`} className="mt-2 flex flex-wrap gap-1.5">
            {/* Two chapters may practise the same skill. */}
            {[...new Set(skills)].map((skill) => (
              <li key={skill} className="max-w-full rounded-full bg-info-wash px-3 py-1 text-sm break-words text-strong">
                {skill}
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  )
}

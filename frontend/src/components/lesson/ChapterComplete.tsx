import { useId, useRef } from 'react'
import { Link } from 'react-router-dom'
import { CheckCircle, ChevronRight, Play } from 'lucide-react'
import { practiceCopy } from '../practice/practiceCopy'
import { useModalFocus } from '../../forum/hooks/useModalFocus'

export interface ChapterCompleteProps {
  open: boolean
  chapterNumber: number
  chapterTitle: string
  skills: { name: string }[]
  nextHref: string | null
  /** Given, skills of this course are due for practice, and this opens a set. */
  practiceHref?: string | null
  /** Given, the chapter has a film, and this opens it. */
  onWatchFilm?: () => void
  onClose: () => void
}

const focusRing = 'focus-visible:outline-2 focus-visible:outline-offset-3 focus-visible:outline-focus'

// Shown when a learner finishes a chapter's quiz. Every chapter stays open, so
// this names what was practised and where to go next: no score, no pass mark.
function ChapterCompleteDialog({
  chapterNumber,
  chapterTitle,
  skills,
  nextHref,
  practiceHref,
  onWatchFilm,
  onClose,
}: Omit<ChapterCompleteProps, 'open'>) {
  const dialogRef = useRef<HTMLDivElement>(null)
  const titleId = useId()
  useModalFocus(true, dialogRef, onClose)

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-footer/75 p-4" onClick={onClose}>
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className="w-full max-w-md rounded-2xl border border-edge-strong bg-panel-raised px-8 py-10 text-center shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <CheckCircle className="mx-auto mb-6 h-14 w-14 text-success" aria-hidden="true" />
        <h2 id={titleId} className="mb-6 text-2xl font-bold text-strong text-balance">
          Chapter {chapterNumber} complete: {chapterTitle}
        </h2>

        {skills.length > 0 && (
          <section className="mb-8 text-left">
            <h3 className="mb-3 text-sm font-semibold text-muted">Skills practised</h3>
            <ul className="space-y-2">
              {skills.map((skill) => (
                <li key={skill.name} className="flex items-start gap-2 text-default">
                  <CheckCircle className="mt-0.5 h-5 w-5 shrink-0 text-success" aria-hidden="true" />
                  <span>{skill.name}</span>
                </li>
              ))}
            </ul>
          </section>
        )}

        <div className="flex flex-col-reverse justify-center gap-3 sm:flex-row sm:flex-wrap">
          <button
            type="button"
            data-autofocus={nextHref ? undefined : true}
            onClick={onClose}
            className={`rounded-lg border border-chip-edge bg-wash px-6 py-3 font-medium text-strong transition-colors hover:bg-wash-strong ${focusRing}`}
          >
            Close
          </button>
          {onWatchFilm && (
            <button
              type="button"
              onClick={onWatchFilm}
              className={`flex items-center justify-center gap-2 rounded-lg border border-chip-edge bg-wash px-6 py-3 font-medium text-strong transition-colors hover:bg-wash-strong ${focusRing}`}
            >
              <Play className="h-4 w-4" aria-hidden="true" />
              <span>Watch the film</span>
            </button>
          )}
          {practiceHref && (
            <Link
              to={practiceHref}
              onClick={onClose}
              className={`flex items-center justify-center rounded-lg border border-chip-edge bg-wash px-6 py-3 font-medium text-strong transition-colors hover:bg-wash-strong ${focusRing}`}
            >
              {practiceCopy.afterChapter}
            </Link>
          )}
          {nextHref && (
            <Link
              to={nextHref}
              data-autofocus
              onClick={onClose}
              className={`flex items-center justify-center gap-2 rounded-lg bg-go px-6 py-3 font-medium text-on-go transition-colors hover:bg-go-hover active:bg-go-press ${focusRing}`}
            >
              <span>Next chapter</span>
              <ChevronRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          )}
        </div>
      </div>
    </div>
  )
}

export default function ChapterComplete({ open, ...props }: ChapterCompleteProps) {
  // Mounted only while open, so focus moves in on open and back out on close.
  if (!open) return null
  return <ChapterCompleteDialog {...props} />
}

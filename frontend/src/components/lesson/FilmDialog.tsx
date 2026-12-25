import { useId, useRef } from 'react'
import { X } from 'lucide-react'
import { useModalFocus } from '../../forum/hooks/useModalFocus'
import LessonFilm, { type LessonVideo } from './LessonFilm'

/** A chapter's film over the page, opened by its "Watch the film" button. */
export default function FilmDialog({ video, onClose }: { video: LessonVideo; onClose: () => void }) {
  const dialog = useRef<HTMLDivElement>(null)
  const titleId = useId()
  useModalFocus(true, dialog, onClose)

  return (
    // Above the end screens (z-40) and their confetti (z-50).
    <div className="fixed inset-0 z-60 overflow-y-auto bg-footer/90" onClick={onClose}>
      <div className="flex min-h-full items-center justify-center p-4">
        <div
          ref={dialog}
          role="dialog"
          aria-modal="true"
          aria-labelledby={titleId}
          className="w-full max-w-5xl rounded-2xl border border-edge-strong bg-panel-raised p-4 shadow-2xl sm:p-6"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="mb-4 flex items-center justify-between gap-4">
            <h2 id={titleId} className="min-w-0 text-xl font-bold break-words text-strong">
              {video.title}
            </h2>
            <button
              type="button"
              data-autofocus
              onClick={onClose}
              aria-label="Close the film"
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-strong transition-colors hover:bg-wash-strong focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
            >
              <X className="h-5 w-5" aria-hidden="true" />
            </button>
          </div>
          <LessonFilm video={video} start="asked" />
        </div>
      </div>
    </div>
  )
}

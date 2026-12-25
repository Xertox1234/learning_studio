import { useId, useLayoutEffect, useRef } from 'react'
import { X } from 'lucide-react'
import LessonFilm, { type LessonVideo } from './LessonFilm'

/**
 * A chapter's film over the page, opened by its "Watch the film" button.
 *
 * A native modal dialog, not useModalFocus: while one of Chrome's own video controls has
 * focus, the page never sees a key press, so only the browser can close it on Escape.
 */
export default function FilmDialog({ video, onClose }: { video: LessonVideo; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null)
  const titleId = useId()

  // A layout effect: its cleanup runs while the dialog is still on the page, and closing it
  // there gives focus back to the button that opened it.
  useLayoutEffect(() => {
    const element = dialog.current
    element?.showModal()
    return () => element?.close()
  }, [])

  return (
    <dialog
      ref={dialog}
      aria-labelledby={titleId}
      className="m-auto w-[calc(100%-2rem)] max-w-5xl rounded-2xl border border-edge-strong bg-panel-raised text-default shadow-2xl backdrop:bg-footer/90"
      // Escape. The page takes the dialog away, so it must not close by itself first.
      onCancel={(e) => {
        e.preventDefault()
        onClose()
      }}
      // Only the backdrop is the dialog itself; everything drawn is inside the box below.
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose()
      }}
    >
      <div className="p-4 sm:p-6">
        <div className="mb-4 flex items-center justify-between gap-4">
          <h2 id={titleId} className="min-w-0 text-xl font-bold break-words text-strong">
            {video.title}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close the film"
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-strong transition-colors hover:bg-wash-strong focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>
        <LessonFilm video={video} start="asked" />
      </div>
    </dialog>
  )
}

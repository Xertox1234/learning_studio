import { useEffect, useRef, useState } from 'react'
import { Play } from 'lucide-react'
import { prefersReducedMotion, savesData } from '../../utils/playback'

/** A LessonVideo as the API sends it (video_as_json in apps/blog/lesson_videos.py). */
export interface LessonVideo {
  title: string
  src: string
  poster: string
  captions: string
  /** Everything said, one entry per paragraph. */
  transcript: string[]
}

export interface LessonFilmProps {
  video: LessonVideo
  /**
   * 'polite': start by itself unless the learner asked for less motion or to save data.
   * 'asked': the learner just pressed a button to watch it, so start whatever they set.
   */
  start: 'polite' | 'asked'
  /** Called when the film has played to its end, or can't be played at all. */
  onDone?: () => void
}

/**
 * A lesson's film with the browser's own controls (pause, seek, sound, captions, full
 * screen) and its transcript. A browser that refuses to start it, or a learner who asked
 * for less motion, gets the poster and a play button. A film that fails leaves a note and
 * the open transcript, so nothing said in it is lost.
 */
export default function LessonFilm({ video, start, onDone }: LessonFilmProps) {
  const [startsItself] = useState(() => start === 'asked' || !(prefersReducedMotion() || savesData()))
  const [needsPress, setNeedsPress] = useState(!startsItself)
  const [failed, setFailed] = useState(false)
  const film = useRef<HTMLVideoElement>(null)

  // Run straight after the press that brought the film, so the browser allows its sound.
  useEffect(() => {
    if (!startsItself) return
    film.current?.play()?.catch((error: unknown) => {
      // Refused. An AbortError only means the film was taken off the page first.
      if (error instanceof DOMException && error.name === 'NotAllowedError') setNeedsPress(true)
    })
  }, [startsItself])

  const play = () => {
    // The button goes once the film plays; focus moves to the film's own controls.
    film.current?.focus()
    film.current?.play()?.catch(() => {})
  }

  const transcript = video.transcript.filter((paragraph) => paragraph.trim() !== '')

  return (
    <div className="flex flex-col gap-3">
      {failed ? (
        <p className="rounded-xl bg-wash p-4 text-default" role="status">
          This video can&apos;t be played right now. You can read what it says instead.
        </p>
      ) : (
        // As wide as the page allows while the film's whole height stays on the screen.
        <div className="relative mx-auto aspect-video w-full max-w-[max(18rem,calc((100dvh-17rem)*16/9))] overflow-hidden rounded-2xl bg-footer">
          <video
            ref={film}
            className="h-full w-full focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-focus"
            src={video.src}
            poster={video.poster}
            aria-label={video.title}
            controls
            playsInline
            preload={startsItself ? 'auto' : 'none'}
            // Named as a stop of its own: a dialog's focus trap doesn't know media controls.
            tabIndex={0}
            onPlay={() => setNeedsPress(false)}
            onEnded={onDone}
            onError={() => {
              setFailed(true)
              onDone?.()
            }}
          >
            <track kind="captions" src={video.captions} srcLang="en" label="English" />
          </video>
          {needsPress && (
            <button
              type="button"
              onClick={play}
              className="absolute top-1/2 left-1/2 flex min-h-11 -translate-x-1/2 -translate-y-1/2 items-center gap-2 rounded-full bg-go px-6 py-3 font-medium text-on-go shadow-lg transition-colors hover:bg-go-hover active:bg-go-press focus-visible:outline-2 focus-visible:outline-offset-3 focus-visible:outline-focus"
            >
              <Play className="h-5 w-5" aria-hidden="true" />
              Play the video
            </button>
          )}
        </div>
      )}
      {transcript.length > 0 && (
        <details open={failed || undefined}>
          <summary
            tabIndex={0}
            className="w-fit cursor-pointer font-semibold text-muted focus-visible:outline-2 focus-visible:outline-offset-3 focus-visible:outline-focus"
          >
            Read the transcript
          </summary>
          <div className="mt-3 max-w-[70ch] space-y-3 text-default">
            {transcript.map((paragraph, i) => (
              <p key={i}>{paragraph}</p>
            ))}
          </div>
        </details>
      )}
    </div>
  )
}

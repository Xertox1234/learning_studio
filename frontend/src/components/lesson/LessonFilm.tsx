import { useRef, useState } from 'react'
import { FilmTranscript, PlayFilmButton } from './FilmParts'
import { useFilmStart } from './useFilmStart'

/** A LessonVideo as the API sends it (video_as_json in apps/blog/lesson_videos.py). */
export interface LessonVideo {
  title: string
  src: string
  poster: string
  captions: string
  /** Everything said, one entry per paragraph. */
  transcript: string[]
}

/** A recap as the API sends it (recap_as_json): it stops to ask the lesson's last question. */
export interface RecapVideo extends LessonVideo {
  /** The second it stops at. Its transcript ends there too. */
  stop_at: number
  /** What is said after the stop, which gives the answer away. */
  ending_transcript: string[]
  /** What to look at again after a wrong answer; may be empty. */
  wrong_hint: string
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
  const [failed, setFailed] = useState(false)
  const film = useRef<HTMLVideoElement>(null)
  const { startsItself, needsPress, setNeedsPress, play } = useFilmStart(film, start)

  return (
    // As wide as the page allows while the film's whole height stays on the screen.
    <div className="mx-auto flex w-full max-w-[max(18rem,calc((100dvh-17rem)*16/9))] flex-col gap-3">
      {failed ? (
        <p className="rounded-xl bg-wash p-4 text-default" role="status">
          This video can&apos;t be played right now. You can read what it says instead.
        </p>
      ) : (
        <div className="relative aspect-video w-full overflow-hidden rounded-2xl bg-footer">
          <video
            ref={film}
            className="h-full w-full focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-focus"
            // The captions may be on another host (R2), and load only if the film asks this way.
            crossOrigin="anonymous"
            src={video.src}
            poster={video.poster}
            aria-label={video.title}
            controls
            playsInline
            preload={startsItself ? 'auto' : 'none'}
            // Said outright, as not every browser lets a script focus a film for its controls alone.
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
          {needsPress && <PlayFilmButton onPlay={play} />}
        </div>
      )}
      <FilmTranscript paragraphs={video.transcript} open={failed} />
    </div>
  )
}

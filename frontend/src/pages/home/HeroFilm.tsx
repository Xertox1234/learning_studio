import { useEffect, useRef, useState } from 'react'
import clip from '@/assets/landing/hero/tutors-lanes.mp4'
import still from '@/assets/landing/hero/tutors-lanes-end.webp'

/** Where the clip is: not started (or not shown), running, or finished. */
type Phase = 'still' | 'playing' | 'done'

/** The clip must start this soon after the page opens, or it is dropped: it never plays late. */
const START_WITHIN_MS = 2500
/** Once started, the clip (4.9 seconds long) has this long to finish before it is dropped: nothing here moves for more than five seconds. */
const FINISH_WITHIN_MS = 5000

const prefersReducedMotion = (): boolean =>
  typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches

/** True when the browser says the visitor asked to save data (not every browser tells). */
const savesData = (): boolean =>
  (navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData === true

/**
 * The picture at the top of the landing page: the four tutors race in and stop
 * on the right, leaving the left clear for the hero card.
 *
 * The still is the clip's last frame and is always there, so the hero is whole
 * without the clip: when it has not loaded, cannot play, or the visitor asked
 * for less motion or to save data (then it is not put on the page at all). The
 * clip plays once, under five seconds, and fades out over the still it ends on.
 * A clip that is slow to start or stops part-way is taken off the page, so the
 * hero never moves late and never rests on a frame from the middle.
 */
export default function HeroFilm() {
  const [motion, setMotion] = useState(() => !prefersReducedMotion() && !savesData())
  const [phase, setPhase] = useState<Phase>('still')
  const video = useRef<HTMLVideoElement>(null)

  useEffect(() => {
    if (!motion) return
    // The autoplay attribute starts it where allowed; where it is refused, the still stays.
    video.current?.play?.()?.catch(() => setPhase('done'))
  }, [motion])

  // Not started in time, or started and not finished in time: the clip goes and the still stays.
  useEffect(() => {
    if (!motion || phase === 'done') return
    const limit = phase === 'still' ? START_WITHIN_MS : FINISH_WITHIN_MS
    const timer = window.setTimeout(() => {
      setMotion(false)
      setPhase('done')
    }, limit)
    return () => window.clearTimeout(timer)
  }, [motion, phase])

  return (
    <div className="lp-film" data-phase={phase}>
      <img
        className="lp-film__still"
        src={still}
        width="2048"
        height="1024"
        alt="The four tutors standing side by side on lanes of coloured light: Alto the bear, Orb the astronaut robot, Shard the fox and Joe the gorilla, who towers over the other three."
      />
      {motion && (
        <video
          ref={video}
          className="lp-film__clip"
          src={clip}
          muted
          playsInline
          autoPlay
          preload="auto"
          aria-hidden="true"
          tabIndex={-1}
          onPlaying={() => setPhase('playing')}
          onEnded={() => setPhase('done')}
          onError={() => setPhase('done')}
        />
      )}
    </div>
  )
}

import { useCallback, useEffect, useRef, useState } from 'react'
import { TutorAvatar, type Expression } from '../../components/tutor'

const GLANCE_MS = 1500
const SMILE_MS = 2400
/** Glances that start by themselves; after these the robot only answers the visitor. */
const OWN_GLANCES = 3
const FIRST_GLANCE_MS = 2500
const BETWEEN_GLANCES_MS = 9000

interface Props {
  /** Goes up each time the visitor does something in the editor. */
  activity: number
}

/**
 * The tutor robot peeking out from behind the hero's lesson editor. Now and
 * then it looks over at the editor and then smiles with its eyes: a few times
 * unprompted, and whenever the visitor works in the editor. It keeps still
 * for visitors who ask for reduced motion.
 */
export default function HeroTutor({ activity }: Props) {
  const [expression, setExpression] = useState<Expression>('neutral')
  const busy = useRef(false)
  const timers = useRef<number[]>([])

  const beat = useCallback(() => {
    if (busy.current) return
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return
    busy.current = true
    setExpression('glance')
    const smile = window.setTimeout(() => setExpression('happy'), GLANCE_MS)
    const rest = window.setTimeout(() => {
      setExpression('neutral')
      busy.current = false
      // This glance is over: forget its timers.
      timers.current = timers.current.filter((id) => id !== smile && id !== rest)
    }, GLANCE_MS + SMILE_MS)
    timers.current.push(smile, rest)
  }, [])

  useEffect(() => {
    const own: number[] = []
    for (let i = 0; i < OWN_GLANCES; i += 1) {
      own.push(window.setTimeout(beat, FIRST_GLANCE_MS + i * BETWEEN_GLANCES_MS))
    }
    return () => {
      own.forEach((id) => window.clearTimeout(id))
      // Stop a glance that is under way, and let the next one start.
      // eslint-disable-next-line react-hooks/exhaustive-deps -- the timers of whatever glance is running at cleanup
      timers.current.forEach((id) => window.clearTimeout(id))
      timers.current = []
      busy.current = false
    }
  }, [beat])

  useEffect(() => {
    if (activity === 0) return
    const id = window.setTimeout(beat, 0)
    return () => window.clearTimeout(id)
  }, [activity, beat])

  return (
    <div className="lp-peek">
      <TutorAvatar expression={expression} paused={expression === 'neutral'} label="The tutor robot" />
    </div>
  )
}

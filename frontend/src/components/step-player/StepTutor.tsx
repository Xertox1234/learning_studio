import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useMemo,
  useReducer,
  useRef,
  useState,
  type ReactNode,
} from 'react'
import { createPortal } from 'react-dom'
import { FIRST_TUTOR_STATE, moodFor, nextTutorState, TutorAvatar, type TutorCue } from '../tutor'
import type { StepStatus } from './StepFooter'

// The tutor robot in the footer's left corner. Every card draws its own
// footer, so the robot lives in one DOM node that the player owns and each
// footer adopts: the 3D scene is loaded once and survives from card to card.

interface TutorStage {
  node: HTMLElement
  report: (cue: TutorCue) => void
}

/** How long the robot moves after a cue. WCAG 2.2.2 allows five seconds. */
export const MOVE_SECONDS = 5

const TutorStageContext = createContext<TutorStage | null>(null)

function cueFor(status: StepStatus): TutorCue {
  if (status === 'correct') return 'correct'
  if (status === 'incorrect') return 'incorrect'
  return 'rest'
}

/** Owns the robot for a whole lesson. Footers inside it show the robot. */
export function StepTutorProvider({ children }: { children: ReactNode }) {
  const [node] = useState(() => {
    const element = document.createElement('div')
    element.className = 'sp-tutor'
    // Decoration here: the verdict beside it already says what happened.
    element.setAttribute('aria-hidden', 'true')
    return element
  })
  const [state, report] = useReducer(nextTutorState, FIRST_TUTOR_STATE)
  const stage = useMemo(() => ({ node, report }), [node])
  const mood = moodFor(state.cue)

  // The robot moves for a few seconds after each cue, then holds still:
  // motion that starts by itself must not run on beside the exercise.
  const [stillAfterTurn, setStillAfterTurn] = useState(-1)
  useEffect(() => {
    const timer = window.setTimeout(() => setStillAfterTurn(state.turn), MOVE_SECONDS * 1000)
    return () => window.clearTimeout(timer)
  }, [state.turn])

  return (
    <TutorStageContext.Provider value={stage}>
      {children}
      {createPortal(
        <TutorAvatar
          framing="bust"
          paused={stillAfterTurn === state.turn}
          expression={mood.expression}
          gesture={mood.gesture ? { name: mood.gesture, id: state.turn } : undefined}
        />,
        node,
      )}
    </TutorStageContext.Provider>
  )
}

/** Where the robot stands in a footer. Draws nothing outside a provider. */
export function StepTutorSlot({ status }: { status: StepStatus }) {
  const stage = useContext(TutorStageContext)
  const slot = useRef<HTMLDivElement>(null)
  const report = stage?.report
  const node = stage?.node

  useLayoutEffect(() => {
    if (!node || !slot.current) return
    slot.current.appendChild(node)
    return () => node.remove()
  }, [node])

  const cue = cueFor(status)
  const tell = useCallback(() => report?.(cue), [report, cue])
  useEffect(tell, [tell])

  if (!stage) return null
  return <div ref={slot} className="sp-tutor-slot" />
}

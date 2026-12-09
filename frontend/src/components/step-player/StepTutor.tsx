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
import {
  FIRST_TUTOR_STATE,
  moodFor,
  nextTutorState,
  TutorAvatar,
  type Expression,
  type Gesture,
  type TutorCue,
} from '../tutor'
import { askTutor, type TutorTarget } from './askTutor'
import type { StepStatus } from './StepFooter'
import TutorChat, { HINT_QUESTION, type ChatEntry, type TutorChatState } from './TutorChat'
import { remainingNote } from './tutorNotes'

// The tutor robot in the footer's left corner. Every card draws its own
// footer, so the robot lives in one DOM node that the player owns and each
// footer adopts: the 3D scene is loaded once and survives from card to card.

interface TutorStage {
  node: HTMLElement
  report: (cue: TutorCue) => void
  /** The conversation, when the lesson has a tutor to ask. */
  chat: TutorChatState | null
}

/** What the robot shows for the chat: thinking, then the reply's own face and gesture. */
interface ChatMood {
  expression: Expression
  gesture?: Gesture
  /** Counts chat moods, so each one moves the robot again. */
  beat: number
  /** The footer turn it belongs to; a later verdict replaces it. */
  turn: number
}

// Gesture ids for the chat start here, clear of the footer's turn numbers.
const CHAT_GESTURE_IDS = 100_000

/** How long the robot moves after a cue. WCAG 2.2.2 allows five seconds. */
export const MOVE_SECONDS = 5

const TutorStageContext = createContext<TutorStage | null>(null)

function cueFor(status: StepStatus): TutorCue {
  if (status === 'correct') return 'correct'
  if (status === 'incorrect') return 'incorrect'
  return 'rest'
}

/**
 * Owns the robot for a whole lesson. Footers inside it show the robot. With
 * `chat`, the learner can also ask it about the card they are on.
 */
export function StepTutorProvider({
  children,
  chat: target,
  knownWorth,
  onOpenChange,
}: {
  children: ReactNode
  chat?: TutorTarget
  /** What cards were worth when the lesson opened, so a reload still says it. */
  knownWorth?: Record<string, number>
  /** Told each time the chat panel opens or closes, e.g. so the player can give it a column. */
  onOpenChange?: (open: boolean) => void
}) {
  const [node] = useState(() => {
    const element = document.createElement('div')
    element.className = 'sp-tutor'
    // Decoration here: the verdict and the chat's words say what happened.
    element.setAttribute('aria-hidden', 'true')
    return element
  })
  const [state, report] = useReducer(nextTutorState, FIRST_TUTOR_STATE)

  const [open, setOpen] = useState(false)
  const [entries, setEntries] = useState<ChatEntry[]>([])
  const [draft, setDraft] = useState('')
  const [pending, setPending] = useState(false)
  // An error belongs to the card it happened on; the next card starts clean.
  const [failure, setFailure] = useState({ text: '', cardKey: '' })
  const [remaining, setRemaining] = useState<number | null>(null)
  // What each card is worth after the tutor's help on it, as the server reported.
  const [worth, setWorth] = useState<Record<string, number>>({})
  const [chatMood, setChatMood] = useState<ChatMood | null>(null)
  // What arrived while the panel was closed, for a screen reader. Opening the panel clears it.
  const [unheard, setUnheard] = useState('')
  const changeOpen = useCallback((next: boolean) => {
    setOpen(next)
    setUnheard('')
  }, [])
  const onOpenChangeRef = useRef(onOpenChange)
  useEffect(() => {
    onOpenChangeRef.current = onOpenChange
  }, [onOpenChange])
  useEffect(() => {
    onOpenChangeRef.current?.(open)
  }, [open])
  const counter = useRef(0)
  // What a reply needs to know when it arrives, which may be cards later.
  const latest = useRef({ turn: state.turn, draft, open })
  useEffect(() => {
    latest.current = { turn: state.turn, draft, open }
  }, [state.turn, draft, open])

  const pageId = target?.pageId
  const cardKey = target?.cardKey
  // The page says which tutor this learner gets. A trial can also end while
  // the page is open: an answer that comes back scripted switches the chat to
  // hints for the rest of the visit.
  const [switched, setSwitched] = useState(false)
  const scripted = target?.mode === 'scripted' || switched
  const mode = scripted ? 'scripted' : 'ai'
  // Switched mid-visit, the hints are there because the AI help ended, unless the course is free.
  const upgrade = target?.mode === 'scripted' ? target.upgrade === true : switched && target?.courseIsFree !== true
  // The cards that got a hint in this visit, so their button offers the next one.
  // The server counts hints per card, so another card starts at its first.
  const [hintedCards, setHintedCards] = useState<ReadonlySet<string>>(() => new Set())
  // Two quick presses of Enter arrive before `pending` has been drawn.
  const busy = useRef(false)
  const send = useCallback(() => {
    // In hint mode there is no question: the button asks for the next hint.
    const text = scripted ? HINT_QUESTION : draft.trim()
    if (!text || busy.current || pageId === undefined || cardKey === undefined) return
    busy.current = true
    const show = (expression: Expression, gesture?: Gesture): void => {
      counter.current += 1
      setChatMood({ expression, gesture, beat: counter.current, turn: latest.current.turn })
    }
    const say = (from: ChatEntry['from'], words: string): number => {
      counter.current += 1
      const id = counter.current
      setEntries((list) => [...list, { id, from, text: words }])
      return id
    }
    if (!scripted) setDraft('')
    setFailure({ text: '', cardKey })
    setPending(true)
    // A button press is not a question, so it gets no bubble of its own.
    const asked = scripted ? null : say('learner', text)
    show('thinking', 'think')
    void askTutor({ pageId, cardKey }, text).then((answer) => {
      busy.current = false
      setPending(false)
      if (answer.remaining !== null) setRemaining(answer.remaining)
      if (!latest.current.open) {
        // The panel's own note is not on the page to be heard, so the count goes with the words.
        const words = answer.ok ? `Tutor: ${answer.say}` : answer.error
        setUnheard([words, remainingNote(answer.remaining)].filter(Boolean).join(' '))
      }
      if (answer.ok) {
        say('tutor', answer.say)
        if (answer.mode === 'scripted') setSwitched(true)
        // Hint mode stays once the page said so, even if the learner has since subscribed.
        if (scripted || answer.mode === 'scripted') {
          setHintedCards((cards) => (cards.has(cardKey) ? cards : new Set(cards).add(cardKey)))
        }
        const points = answer.cardPoints
        if (points !== null) setWorth((known) => ({ ...known, [cardKey]: points }))
        show(answer.expression, answer.gesture)
      } else {
        setFailure({ text: answer.error, cardKey })
        // Hand the question back to send again, unless the learner has started another.
        if (asked !== null && !latest.current.draft) {
          setDraft(text)
          setEntries((list) => list.filter((entry) => entry.id !== asked))
        }
        show('worried')
      }
    })
  }, [scripted, draft, pageId, cardKey])

  const error = failure.cardKey === cardKey ? failure.text : ''
  const hinted = cardKey !== undefined && hintedCards.has(cardKey)
  // null: not known yet whether the lesson was finished, so the chat says nothing about cost.
  // Hints never cost points.
  const costsPoints = scripted || target?.costsPoints === undefined ? false : target.costsPoints
  // A reply in this visit is newer than what the lesson opened with.
  const cardPoints = cardKey === undefined ? null : (worth[cardKey] ?? knownWorth?.[cardKey] ?? null)

  const chat = useMemo<TutorChatState | null>(
    () =>
      pageId === undefined
        ? null
        : {
            open,
            entries,
            draft,
            pending,
            error,
            remaining,
            costsPoints,
            cardPoints,
            mode,
            upgrade,
            hinted,
            setOpen: changeOpen,
            setDraft,
            send,
          },
    [pageId, open, entries, draft, pending, error, remaining, costsPoints, cardPoints, mode, upgrade, hinted, changeOpen, send],
  )
  const stage = useMemo(() => ({ node, report, chat }), [node, chat])

  // The chat's face holds until the footer has something new to say.
  const fromChat = chatMood && chatMood.turn === state.turn ? chatMood : null
  const mood = moodFor(state.cue)
  const expression = fromChat ? fromChat.expression : mood.expression
  const gestureName = fromChat ? fromChat.gesture : mood.gesture
  const gestureId = fromChat ? CHAT_GESTURE_IDS + fromChat.beat : state.turn
  const moment = `${state.turn}:${fromChat ? fromChat.beat : 0}`

  // The robot moves for a few seconds after each cue, then holds still:
  // motion that starts by itself must not run on beside the exercise.
  const [stillAfter, setStillAfter] = useState('')
  useEffect(() => {
    const timer = window.setTimeout(() => setStillAfter(moment), MOVE_SECONDS * 1000)
    return () => window.clearTimeout(timer)
  }, [moment])

  return (
    <TutorStageContext.Provider value={stage}>
      {children}
      {pageId !== undefined ? (
        <p className="sr-only sp-tutor-heard" aria-live="polite">
          {unheard}
        </p>
      ) : null}
      {createPortal(
        <TutorAvatar
          framing="bust"
          paused={stillAfter === moment}
          expression={expression}
          gesture={gestureName ? { name: gestureName, id: gestureId } : undefined}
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
  return (
    <div className="sp-tutor-slot">
      <div ref={slot} className="sp-tutor-stand" />
      {stage.chat ? <TutorChat chat={stage.chat} /> : null}
    </div>
  )
}

import {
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
  CHARACTER_SPECS,
  DEFAULT_CHARACTER,
  FIRST_TUTOR_STATE,
  moodFor,
  nextTutorState,
  TutorAvatar,
  type Character,
  type Expression,
  type Gesture,
  type TutorCue,
} from '../tutor'
import type { Puzzle } from '../puzzle'
import { ALL_RIGHT_MESSAGE } from '../puzzle/hints'
import { askTutor, type TutorTarget } from './askTutor'
import type { StepStatus } from './StepFooter'
import TutorChat, { HINT_QUESTION, type ChatEntry, type TutorChatState } from './TutorChat'
import { HINTS_END } from './tutorMode'
import { remainingNote } from './tutorNotes'
import { TutorStageContext } from './tutorStage'
import type { LessonVoice } from './lessonVoice'
import TutorColumn from './TutorColumn'
import { tutorLook, type Lit } from './tutorLook'
import { useTalkGesture } from './useTalkGesture'
import { useTutorVoice } from './useTutorVoice'

// The tutor robot in the footer's left corner. Every card draws its own
// footer, so the robot lives in one DOM node that the player owns and each
// footer adopts: the 3D scene is loaded once and survives from card to card.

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
/** The wave with a talking tutor's first words. */
const HELLO_GESTURE_ID = 50_000
/** Alto's glow is soft from close by, where it would hide his face. */
const COLUMN_GLOW = 0.08

/** How long the robot moves after a cue. WCAG 2.2.2 allows five seconds. */
export const MOVE_SECONDS = 5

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
  onAnswer,
  character = DEFAULT_CHARACTER,
  onCharacterChange,
  voice: recorded = null,
  voiceCard,
  voicePlace = true,
  voiceReady = true,
  voiceOpening = true,
  voicePraiseWaits = false,
  onBesideChange,
}: {
  children: ReactNode
  chat?: TutorTarget
  /** Which tutor robot stands in the footer. */
  character?: Character
  /** Given, the chat panel lets the learner pick another tutor. */
  onCharacterChange?: (character: Character) => void
  /** What cards were worth when the lesson opened, so a reload still says it. */
  knownWorth?: Record<string, number>
  /** Told each time the chat panel opens or closes, e.g. so the player can give it a column. */
  onOpenChange?: (open: boolean) => void
  /** Told each time the tutor has answered about a card. */
  onAnswer?: (cardKey: string) => void
  /** Given, the tutor stands big beside the card and says these lines. */
  voice?: LessonVoice | 'loading' | null
  /** The card he talks about: its first block's id. Without one he stands there in silence. */
  voiceCard?: string
  /** False where there is no card to stand beside. */
  voicePlace?: boolean
  /** False while something else has the learner's attention: he starts after it. */
  voiceReady?: boolean
  /** False when something else has just introduced the card: he leaves his own opening line out. */
  voiceOpening?: boolean
  /** True while a right answer's line has to wait, e.g. for a film to end. */
  voicePraiseWaits?: boolean
  /** Told when he steps beside the card or back, and which part of the card he lights up. */
  onBesideChange?: (beside: boolean, lit: Lit | null) => void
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
  // Before the panel is seen: the player's class puts it in its place.
  useLayoutEffect(() => {
    onOpenChangeRef.current = onOpenChange
  }, [onOpenChange])
  useLayoutEffect(() => {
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
  const cardLabel = target?.cardLabel ?? ''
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
  // The cards whose hints have run out and whose closing line has been said, once each.
  // The ref answers at once (two effects in a row, StrictMode's second run); the state draws.
  const closedRef = useRef<Set<string>>(new Set())
  const [closedCards, setClosedCards] = useState<ReadonlySet<string>>(() => new Set())
  // How many of each puzzle card's own hint messages are already in the log.
  const copied = useRef<Record<string, number>>({})

  const show = useCallback((expression: Expression, gesture?: Gesture): void => {
    counter.current += 1
    setChatMood({ expression, gesture, beat: counter.current, turn: latest.current.turn })
  }, [])
  const say = useCallback((from: ChatEntry['from'], words: readonly string[], key: string, label: string): number => {
    const added = words.map((text) => {
      counter.current += 1
      return { id: counter.current, from, text, cardKey: key, cardLabel: label }
    })
    setEntries((list) => [...list, ...added])
    return counter.current
  }, [])

  /** The card's hints have run out: say so, once per card. */
  const closeCard = useCallback(
    (key: string, label: string) => {
      if (closedRef.current.has(key)) return
      closedRef.current.add(key)
      setClosedCards(new Set(closedRef.current))
      say('tutor', [HINTS_END], key, label)
      show('neutral')
    },
    [say, show],
  )

  /**
   * Copies a puzzle card's own hint messages into the log, whoever asked for
   * them (the card's button, H or the panel), and closes the card after the last.
   * A solved puzzle is not closed: it just loses the button (TutorChat's
   * showHint), and its own success state is the last word.
   * Hint mode only: with the AI the panel is a conversation, not the hints.
   */
  const syncPuzzle = useCallback(
    (puzzle: Pick<Puzzle, 'hintMessages' | 'hintsLeft'>) => {
      if (!scripted || cardKey === undefined) return
      const messages = puzzle.hintMessages
      const already = copied.current[cardKey] ?? 0
      if (messages.length > already) {
        say('tutor', messages.slice(already), cardKey, cardLabel)
        show('happy', 'point')
      }
      copied.current[cardKey] = messages.length
      if (puzzle.hintsLeft === 0) closeCard(cardKey, cardLabel)
    },
    [scripted, cardKey, cardLabel, say, show, closeCard],
  )

  // Two quick presses of Enter arrive before `pending` has been drawn.
  const busy = useRef(false)
  const send = useCallback(
    (local = false) => {
      // In hint mode there is no question: the button asks for the next hint.
      const text = scripted ? HINT_QUESTION : draft.trim()
      if (!text || busy.current || pageId === undefined || cardKey === undefined) return
      busy.current = true
      const label = cardLabel
      if (!scripted) setDraft('')
      setFailure({ text: '', cardKey })
      setPending(true)
      // A button press is not a question, so it gets no bubble of its own.
      const asked = scripted ? null : say('learner', [text], cardKey, label)
      // A stored hint is read, not thought up: no thinking face for it.
      if (!scripted) show('thinking', 'think')
      void askTutor({ pageId, cardKey }, text).then((answer) => {
        busy.current = false
        setPending(false)
        if (answer.remaining !== null) setRemaining(answer.remaining)
        if (answer.ok) onAnswer?.(cardKey)
        // The trial ended mid-visit on a card with a puzzle: the panel turns to the
        // puzzle's own hints, so the server's reply (and the question it answered) goes.
        const toLocal = answer.ok && answer.mode === 'scripted' && !scripted && local
        if (!latest.current.open) {
          // The panel's own note is not on the page to be heard, so the count goes with the words.
          const words = toLocal ? '' : answer.ok ? `Tutor: ${answer.say}` : answer.error
          setUnheard([words, remainingNote(answer.remaining)].filter(Boolean).join(' '))
        }
        if (toLocal) {
          setSwitched(true)
          if (asked !== null) setEntries((list) => list.filter((entry) => entry.id !== asked))
          show('neutral')
        } else if (answer.ok) {
          const hints = scripted || answer.mode === 'scripted'
          // The closing line is said once per card, by closeCard, in the client's words.
          if (!(hints && answer.closing)) say('tutor', [answer.say], cardKey, label)
          if (answer.mode === 'scripted') setSwitched(true)
          // Hint mode stays once the page said so, even if the learner has since subscribed.
          if (hints) {
            setHintedCards((cards) => (cards.has(cardKey) ? cards : new Set(cards).add(cardKey)))
          }
          const points = answer.cardPoints
          if (points !== null) setWorth((known) => ({ ...known, [cardKey]: points }))
          show(answer.expression, answer.gesture)
          if (hints && answer.last) closeCard(cardKey, label)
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
    },
    [scripted, draft, pageId, cardKey, cardLabel, say, show, closeCard, onAnswer],
  )

  const error = failure.cardKey === cardKey ? failure.text : ''
  const hinted = cardKey !== undefined && hintedCards.has(cardKey)
  const closed = cardKey !== undefined && closedCards.has(cardKey)
  const storedHints = target?.storedHints === true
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
            cardKey: cardKey ?? '',
            cardLabel,
            storedHints,
            closed,
            character,
            setCharacter: onCharacterChange,
            setOpen: changeOpen,
            setDraft,
            send,
            syncPuzzle,
          },
    [
      pageId,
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
      cardKey,
      cardLabel,
      storedHints,
      closed,
      character,
      onCharacterChange,
      changeOpen,
      send,
      syncPuzzle,
    ],
  )

  // The talking tutor. He keeps his place while the chat is open: in the wide column it opens above him.
  const beside = Boolean(recorded) && voicePlace
  const [strip, setStrip] = useState(false)
  const [askPlace, setAskPlace] = useState<HTMLElement | null>(null)
  const ask = strip ? null : askPlace
  const voice = useTutorVoice(recorded === 'loading' ? null : recorded, beside ? voiceCard : undefined, {
    ready: voiceReady,
    quiet: open,
    opening: voiceOpening,
    praiseWaits: voicePraiseWaits,
  })
  const part = voice.mark === null ? undefined : voice.line?.marks[voice.mark]?.target
  const lit: Lit | null = !beside || open || !part ? null : part === 'gap' && voice.line?.when === 'hint' ? 'hinted' : part
  const onBesideChangeRef = useRef(onBesideChange)
  useLayoutEffect(() => {
    onBesideChangeRef.current = onBesideChange
  }, [onBesideChange])
  useLayoutEffect(() => {
    onBesideChangeRef.current?.(beside, lit)
  }, [beside, lit])

  const heard = useRef(voice)
  useEffect(() => {
    heard.current = voice
  }, [voice])
  const [tell] = useState(() => ({
    verdict: (status: StepStatus) => heard.current.verdict(status),
    hint: (level: number) => heard.current.hint(level),
    answering: () => heard.current.hush(),
  }))
  const [eyes] = useState(() => tutorLook(node))
  useEffect(() => eyes.notice(lit, voice.talking), [eyes, lit, voice.talking])
  useEffect(() => (beside ? eyes.watch() : undefined), [beside, eyes])

  const stage = useMemo(() => ({ node, report, chat, beside, ask, tell }), [node, chat, beside, ask, tell])

  // The chat's face holds until the footer has something new to say.
  const fromChat = chatMood && chatMood.turn === state.turn ? chatMood : null
  const mood = moodFor(state.cue, character)
  // Introducing a card, he asks or tells; between lines he is friendly, not blank.
  const introducing = voice.talking && voice.line?.when === 'opens'
  const speakingFace: Expression = introducing ? (voice.line?.text.endsWith('?') ? 'question' : 'neutral') : 'happy'
  const resting = state.cue === 'rest' || state.cue === 'greet'
  const expression = fromChat ? fromChat.expression : beside && resting ? speakingFace : mood.expression
  const hello = state.cue === 'greet' && voice.begun
  const moment = `${state.turn}:${fromChat ? fromChat.beat : 0}`
  // A verdict has a gesture of its own; explaining a card or a hint, he nods and points.
  const explaining = beside && voice.talking && (voice.line?.when === 'opens' || voice.line?.when === 'hint') ? voice.line : null
  const whileTalking = useTalkGesture(explaining, lit !== null, { moment, greeting: hello })
  const gestureName = whileTalking?.name ?? (fromChat ? fromChat.gesture : mood.gesture)
  const gestureId = whileTalking?.id ?? (fromChat ? CHAT_GESTURE_IDS + fromChat.beat : hello ? HELLO_GESTURE_ID : state.turn)

  // The robot moves for a few seconds after each cue, then holds still:
  // motion that starts by itself must not run on beside the exercise.
  const [stillAfter, setStillAfter] = useState('')
  useEffect(() => {
    // A character that eases to rest first is asked early, so it is still on time.
    const { settleSeconds, faceSettleSeconds = 0 } = CHARACTER_SPECS[character]
    const moving = MOVE_SECONDS - settleSeconds - faceSettleSeconds
    const timer = window.setTimeout(() => setStillAfter(moment), moving * 1000)
    return () => window.clearTimeout(timer)
  }, [moment, character])

  return (
    <TutorStageContext.Provider value={stage}>
      {beside && (
        <TutorColumn
          voice={voice}
          name={CHARACTER_SPECS[character].name}
          node={node}
          asking={open}
          silent={voiceCard === undefined}
          onStrip={setStrip}
          onAskPlace={pageId === undefined ? undefined : setAskPlace}
        />
      )}
      {children}
      {pageId !== undefined ? (
        <p className="sr-only sp-tutor-heard" aria-live="polite">
          {unheard}
        </p>
      ) : null}
      {createPortal(
        <TutorAvatar
          // The wide column shows all of him; the strip and the footer are too small for that.
          framing={beside && !strip ? 'full' : 'bust'}
          character={character}
          // Beside the card he has a button that holds him still (WCAG 2.2.2), so he may go on moving.
          paused={beside ? voice.still : stillAfter === moment}
          speaking={beside && voice.babbling ? 0.8 : 0}
          mouth={beside ? voice.mouth : undefined}
          look={beside ? eyes.look : undefined}
          glow={beside ? COLUMN_GLOW : undefined}
          expression={expression}
          gesture={gestureName ? { name: gestureName, id: gestureId } : undefined}
        />,
        node,
      )}
    </TutorStageContext.Provider>
  )
}

/**
 * Where the robot stands in a footer. Draws nothing outside a provider. Given
 * the card's puzzle (the same one its Hint button uses), the hints panel walks
 * that puzzle's own hints.
 */
export function StepTutorSlot({ status, puzzle }: { status: StepStatus; puzzle?: Puzzle }) {
  const stage = useContext(TutorStageContext)
  const slot = useRef<HTMLDivElement>(null)
  const report = stage?.report
  const node = stage?.node
  const beside = stage?.beside

  useLayoutEffect(() => {
    if (!node || beside || !slot.current) return
    slot.current.appendChild(node)
    return () => node.remove()
  }, [node, beside])

  const cue = cueFor(status)
  const tell = useCallback(() => report?.(cue), [report, cue])
  useEffect(tell, [tell])

  const voice = stage?.tell
  useEffect(() => voice?.verdict(status), [voice, status])
  // Any change to the gaps is the learner answering. A hint that fills one gets its line
  // just after, when it is drawn.
  const store = puzzle?.store
  useEffect(() => {
    if (!voice || !store) return
    let last = store.getSnapshot()
    return store.subscribe(() => {
      const now = store.getSnapshot()
      if (now.slots !== last.slots || now.text !== last.text) voice.answering()
      last = now
    })
  }, [voice, store])
  const given = puzzle?.hintMessages.length ?? 0
  const lastHint = puzzle?.hintMessage
  const spoken = useRef(0)
  useEffect(() => {
    // With nothing wrong there is no gap to point at, and the hint's own words say so.
    if (voice && given > spoken.current && lastHint !== ALL_RIGHT_MESSAGE) voice.hint(given)
    spoken.current = given
  }, [voice, given, lastHint])

  // Every hint the puzzle gives reaches the log, the panel's own presses and the card's alike.
  const syncPuzzle = stage?.chat?.syncPuzzle
  const hintMessages = puzzle?.hintMessages
  const hintsLeft = puzzle?.hintsLeft
  useEffect(() => {
    if (syncPuzzle && hintMessages && hintsLeft !== undefined) syncPuzzle({ hintMessages, hintsLeft })
  }, [syncPuzzle, hintMessages, hintsLeft])

  if (!stage) return null
  return (
    // The tour points here only where the tutor can be pressed.
    <div className="sp-tutor-slot" data-tour={stage.chat && !stage.ask ? 'tutor' : undefined}>
      <div ref={slot} className="sp-tutor-stand" />
      {stage.chat ? <TutorChat chat={stage.chat} puzzle={puzzle} buttonPlace={stage.ask} /> : null}
    </div>
  )
}

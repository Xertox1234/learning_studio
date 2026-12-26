import { useEffect, useId, useRef, type FormEvent, type KeyboardEvent, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { Link } from 'react-router-dom'
import { Info, MessageCircle, Send, X } from 'lucide-react'
import { hintLabel, type Puzzle } from '../puzzle'
import { type Character, CHARACTERS, CHARACTER_SPECS } from '../tutor'
import { CARD_FLOOR, CARD_POINTS, TUTOR_COST } from './askTutor'
import { NO_HINTS, UPGRADE_NOTE, type TutorMode } from './tutorMode'
import { remainingNote } from './tutorNotes'

export interface ChatEntry {
  id: number
  from: 'learner' | 'tutor'
  text: string
  /** The card it was said on, so the log can mark where each card starts. */
  cardKey: string
  /** What the divider above the card's first entry calls it. */
  cardLabel: string
}

/** The conversation with the tutor. The lesson's provider owns it, so it outlives a card. */
export interface TutorChatState {
  open: boolean
  entries: ChatEntry[]
  draft: string
  pending: boolean
  error: string
  /** Messages left today, once the server has said. */
  remaining: number | null
  /** A question on this card takes points off it. */
  costsPoints: boolean | null
  /** What this card is worth after the questions asked on it, once the server has said. */
  cardPoints: number | null
  /** AI answers questions; 'scripted' hands out the card's own hints, one per press of a button. */
  mode: TutorMode
  /** The hints are there because the learner's AI help ended: the panel says how it comes back. */
  upgrade: boolean
  /** A hint has been shown in this panel, so the button asks for the next one. */
  hinted: boolean
  /** The card the learner is on, and what the log's divider calls it. */
  cardKey: string
  cardLabel: string
  /** The server holds hints for this card (used where the card has no puzzle of its own). */
  storedHints: boolean
  /** This card's hints have run out and the closing line has been said. */
  closed: boolean
  /** The tutor standing in the footer. */
  character: Character
  /** Given, the panel offers the other tutors; the choice is the page's to keep. */
  setCharacter?: (character: Character) => void
  setOpen: (open: boolean) => void
  setDraft: (draft: string) => void
  /** Ask the server. `local`: the card has a puzzle, whose own hints win if the answer turns to hints. */
  send: (local?: boolean) => void
  /** Copy the puzzle's hint messages into the log; after the last, close the card. */
  syncPuzzle: (puzzle: Pick<Puzzle, 'hintMessages' | 'hintsLeft'>) => void
}

/** What the hint button asks the server in hint mode, where the learner types nothing. */
export const HINT_QUESTION = 'Next hint'

// Where Escape belongs to something else: a code editor uses it to let go of
// Tab, and a hint or menu closes itself with it.
const OWNS_ESCAPE = '.cm-editor, [role="dialog"], [role="alertdialog"], [role="menu"], [role="listbox"]'

// The tutor writes `code` in backticks. Everything else is shown as plain text.
function withCode(text: string): ReactNode[] {
  return text.split('`').map((part, i) => (i % 2 === 1 ? <code key={i}>{part}</code> : part))
}

/** A quiet row naming the card whose entries follow. Decoration: the card itself says where the learner is. */
function Divider({ label }: { label: string }) {
  return (
    <p className="sp-chat-divider" aria-hidden="true">
      {label || 'Next card'}
    </p>
  )
}

/** The learner's choice of tutor, as native radios so arrow keys and focus come free. */
function TutorPicker({ character, onChange }: { character: Character; onChange: (next: Character) => void }) {
  const name = useId()
  return (
    <fieldset className="sp-chat-tutors">
      <legend className="sr-only">Your tutor</legend>
      {CHARACTERS.map((id) => (
        <label key={id} className="sp-chat-pick">
          <input type="radio" name={name} value={id} checked={character === id} onChange={() => onChange(id)} />
          {CHARACTER_SPECS[id].name}
        </label>
      ))}
    </fieldset>
  )
}

/**
 * The button on the robot and the chat panel that opens above it. Given the
 * card's puzzle, the panel in hint mode walks that puzzle's own hints. Given
 * `buttonPlace`, the button is drawn there instead, with its words to be seen.
 */
export default function TutorChat({ chat, puzzle, buttonPlace = null }: {
  chat: TutorChatState
  puzzle?: Puzzle
  buttonPlace?: HTMLElement | null
}) {
  const {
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
    setCharacter,
    setOpen,
    setDraft,
    send,
  } = chat
  const scripted = mode === 'scripted'
  // Where this card's hints come from: its puzzle, the server, or nowhere.
  const source = puzzle ? 'puzzle' : storedHints ? 'stored' : 'none'
  // A solved puzzle has nothing left to give: the button goes, with no closing line.
  const showHint =
    scripted && !closed && (puzzle ? puzzle.hintsLeft > 0 && puzzle.status !== 'correct' : source === 'stored')
  const panelId = useId()
  const inputId = useId()
  const costId = useId()
  const upgradeId = useId()
  const trigger = useRef<HTMLButtonElement>(null)
  const input = useRef<HTMLInputElement>(null)
  const hint = useRef<HTMLButtonElement>(null)
  const closeButton = useRef<HTMLButtonElement>(null)
  const log = useRef<HTMLDivElement>(null)
  // Focus follows the learner's own click or key, never a card change that redraws the panel.
  const moveFocus = useRef(false)

  useEffect(() => {
    if (!moveFocus.current) return
    moveFocus.current = false
    // In hint mode there is no message box: focus goes to the hint button, else to Close.
    if (open) (input.current ?? hint.current ?? closeButton.current)?.focus()
    else trigger.current?.focus()
  }, [open])

  // What had focus went away (the message box when the trial ended, the hint
  // button after the last hint): focus goes to the hint button, else to Close.
  useEffect(() => {
    if (!open) return
    const active = document.activeElement
    if (active && active !== document.body) return
    ;(hint.current ?? closeButton.current)?.focus()
  }, [scripted, open, showHint])

  useEffect(() => {
    const element = log.current
    if (element) element.scrollTop = element.scrollHeight
  }, [entries.length, pending, open, cardKey])

  const toggle = (next: boolean): void => {
    moveFocus.current = true
    setOpen(next)
  }

  // Escape closes the panel from anywhere on the page: it stays open from card
  // to card and must never trap a view of the card behind it. Only where
  // nothing else that is focused wants Escape for itself.
  const panel = useRef<HTMLElement>(null)
  useEffect(() => {
    if (!open) return
    const onEscape = (event: globalThis.KeyboardEvent): void => {
      if (event.key !== 'Escape' || event.defaultPrevented) return
      const inPanel = panel.current?.contains(document.activeElement) ?? false
      const target = event.target instanceof Element ? event.target : null
      if (!inPanel && target?.closest(OWNS_ESCAPE)) return
      moveFocus.current = inPanel
      setOpen(false)
    }
    document.addEventListener('keydown', onEscape)
    return () => document.removeEventListener('keydown', onEscape)
  }, [open, setOpen])

  const onSubmit = (event: FormEvent): void => {
    event.preventDefault()
    // Send turns itself off while the tutor thinks; focus must not stay on it.
    input.current?.focus()
    send(puzzle !== undefined)
  }

  const onKeyDown = (event: KeyboardEvent): void => {
    // Mod+Enter is Check / Continue everywhere else on the page; here it sends.
    // In hint mode it does nothing: the button says what will happen, a shortcut would not.
    if (event.key === 'Enter' && (event.metaKey || event.ctrlKey)) {
      if (scripted) {
        event.preventDefault()
        return
      }
      event.preventDefault()
      send(puzzle !== undefined)
    }
  }

  const onHint = (): void => {
    if (puzzle) {
      // The puzzle's own hint, the very one its card button gives; the log hears of it from the puzzle.
      // Focus stays on the panel button, not the blank the hint marks.
      puzzle.hint({ focus: false })
    } else if (!pending) {
      send(false)
    }
  }

  // The log, with a divider wherever the card changes, and one above the card
  // the learner is on when earlier cards have said something.
  const rows: ReactNode[] = []
  let previous: string | null = null
  for (const entry of entries) {
    if (previous !== null && entry.cardKey !== previous) {
      rows.push(<Divider key={`card-${entry.id}`} label={entry.cardLabel} />)
    }
    previous = entry.cardKey
    rows.push(
      <p key={entry.id} className={`sp-chat-msg sp-chat-${entry.from}`}>
        <span className="sr-only">{entry.from === 'tutor' ? 'Tutor: ' : 'You: '}</span>
        {entry.from === 'tutor' ? withCode(entry.text) : entry.text}
      </p>,
    )
  }
  if (previous !== null && previous !== cardKey) rows.push(<Divider key="card-now" label={cardLabel} />)
  const saidHere = entries.some((entry) => entry.cardKey === cardKey)

  const button = (
    <button
      ref={trigger}
      type="button"
      className={buttonPlace ? 'sp-ask' : 'sp-tutor-ask'}
      aria-expanded={open}
      aria-controls={open ? panelId : undefined}
      onClick={() => toggle(!open)}
    >
      <MessageCircle aria-hidden className={buttonPlace ? undefined : 'sp-tutor-ask-icon'} />
      <span className={buttonPlace ? undefined : 'sr-only'}>{scripted ? 'Hints' : 'Ask the tutor'}</span>
    </button>
  )

  return (
    <>
      {buttonPlace ? createPortal(button, buttonPlace) : button}
      {open && (
        <section
          ref={panel}
          id={panelId}
          className="sp-chat"
          role="dialog"
          aria-label={scripted ? 'Hints' : 'Tutor chat'}
          aria-describedby={upgrade ? upgradeId : undefined}
          onKeyDown={onKeyDown}
        >
          <header className="sp-chat-head">
            <h2 className="sp-chat-title">{scripted ? 'Hints' : 'Ask the tutor'}</h2>
            <button
              ref={closeButton}
              type="button"
              className="sp-icon-btn sp-chat-close"
              onClick={() => toggle(false)}
              aria-label={scripted ? 'Close hints' : 'Close the tutor chat'}
            >
              <X aria-hidden />
            </button>
          </header>
          {setCharacter ? <TutorPicker character={character} onChange={setCharacter} /> : null}
          {/* Scrollable, so it takes keyboard focus once there is something in it. */}
          <div
            ref={log}
            className="sp-chat-log"
            role="log"
            aria-live="polite"
            aria-label="Conversation"
            tabIndex={rows.length > 0 || (pending && !scripted) ? 0 : undefined}
          >
            {rows}
            {/* A stored hint is read, not thought up: hint mode shows no "Thinking…". */}
            {pending && !scripted && <p className="sp-chat-msg sp-chat-tutor sp-chat-pending">Thinking…</p>}
          </div>
          {/* Beside the log, not in it: a card change is not a new message to announce. */}
          {scripted && source === 'none' ? (
            <p className="sp-chat-empty">{NO_HINTS}</p>
          ) : (
            !saidHere && (
              <p className="sp-chat-empty">
                {scripted
                  ? "Stuck? I'll show you this card's hints, one at a time."
                  : 'Stuck on this card? Ask me. I give hints, not answers.'}
              </p>
            )
          )}
          {error && (
            <p className="sp-chat-error" role="alert">
              {error}
            </p>
          )}
          {scripted ? (
            showHint && (
              <div className="sp-chat-hints">
                {/* Stays focusable while a hint is on its way: it is the panel's main control. */}
                <button
                  ref={hint}
                  type="button"
                  className="pz-hint sp-chat-hint"
                  aria-disabled={(source === 'stored' && pending) || undefined}
                  onClick={onHint}
                >
                  {puzzle ? hintLabel(puzzle.hintsLeft) : hinted ? 'Next hint' : 'Show a hint'}
                </button>
              </div>
            )
          ) : (
            <>
              <form className="sp-chat-form" onSubmit={onSubmit}>
                <label className="sr-only" htmlFor={inputId}>
                  Your question
                </label>
                <input
                  ref={input}
                  id={inputId}
                  className="sp-chat-input"
                  value={draft}
                  onChange={(event) => setDraft(event.target.value)}
                  maxLength={1000}
                  placeholder="Type your question"
                  autoComplete="off"
                  enterKeyHint="send"
                  // Read with the box, so the cost is heard before a question is sent.
                  aria-describedby={costId}
                />
                <button type="submit" className="sp-chat-send" disabled={pending || !draft.trim()} aria-label="Send">
                  <Send aria-hidden />
                </button>
              </form>
              {/* Said before the learner sends, so the cost is never a surprise. */}
              <p id={costId} className="sp-chat-note">
                {costsPoints === null
                  ? ''
                  : !costsPoints
                  ? 'Asking here takes no points off this card.'
                  : cardPoints !== null
                    ? `This card is now worth ${cardPoints} of ${CARD_POINTS} points.`
                    : `A question takes ${TUTOR_COST} points off this card. It keeps at least ${CARD_FLOOR} of ${CARD_POINTS}.`}
              </p>
            </>
          )}
          {upgrade && (
            <p id={upgradeId} className="sp-chat-upgrade">
              <Info aria-hidden className="sp-chat-upgrade-icon" />
              <span>
                {UPGRADE_NOTE}{' '}
                <Link to="/subscribe" className="sp-chat-upgrade-link">
                  Subscribe
                </Link>
              </span>
            </p>
          )}
          {/* Mounted with the panel, empty, so the words are read out when they arrive.
              In hint mode only a card whose hints come from the server spends a message. */}
          <p className="sp-chat-note sp-chat-remaining" role="status">
            {!scripted || source === 'stored' ? remainingNote(remaining) : ''}
          </p>
        </section>
      )}
    </>
  )
}

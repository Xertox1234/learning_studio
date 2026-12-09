import { useEffect, useId, useRef, type FormEvent, type KeyboardEvent, type ReactNode } from 'react'
import { Info, MessageCircle, Send, X } from 'lucide-react'
import { CARD_FLOOR, CARD_POINTS, TUTOR_COST } from './askTutor'
import { UPGRADE_NOTE, type TutorMode } from './tutorMode'
import { remainingNote } from './tutorNotes'

export interface ChatEntry {
  id: number
  from: 'learner' | 'tutor'
  text: string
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
  setOpen: (open: boolean) => void
  setDraft: (draft: string) => void
  send: () => void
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

/** The button on the robot and the chat panel that opens above it. */
export default function TutorChat({ chat }: { chat: TutorChatState }) {
  const { open, entries, draft, pending, error, remaining, costsPoints, cardPoints, mode, upgrade, hinted, setOpen, setDraft, send } =
    chat
  const scripted = mode === 'scripted'
  const panelId = useId()
  const inputId = useId()
  const costId = useId()
  const upgradeId = useId()
  const trigger = useRef<HTMLButtonElement>(null)
  const input = useRef<HTMLInputElement>(null)
  const hint = useRef<HTMLButtonElement>(null)
  const log = useRef<HTMLDivElement>(null)
  // Focus follows the learner's own click or key, never a card change that redraws the panel.
  const moveFocus = useRef(false)

  useEffect(() => {
    if (!moveFocus.current) return
    moveFocus.current = false
    // In hint mode there is no message box: focus goes to the hint button.
    if (open) (input.current ?? hint.current)?.focus()
    else trigger.current?.focus()
  }, [open])

  // Switched to hints while open (the trial ended): the message box that had focus is gone.
  useEffect(() => {
    if (scripted && open && (document.activeElement === document.body || !document.activeElement)) hint.current?.focus()
  }, [scripted, open])

  useEffect(() => {
    const element = log.current
    if (element) element.scrollTop = element.scrollHeight
  }, [entries.length, pending, open])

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
    send()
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
      send()
    }
  }

  return (
    <>
      <button
        ref={trigger}
        type="button"
        className="sp-tutor-ask"
        aria-expanded={open}
        aria-controls={open ? panelId : undefined}
        onClick={() => toggle(!open)}
      >
        <MessageCircle aria-hidden className="sp-tutor-ask-icon" />
        <span className="sr-only">Ask the tutor</span>
      </button>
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
            <button type="button" className="sp-icon-btn sp-chat-close" onClick={() => toggle(false)} aria-label="Close the tutor chat">
              <X aria-hidden />
            </button>
          </header>
          {/* Scrollable, so it takes keyboard focus. */}
          <div ref={log} className="sp-chat-log" role="log" aria-live="polite" aria-label="Conversation" tabIndex={0}>
            {entries.length === 0 && (
              <p className="sp-chat-empty">
                {scripted
                  ? "Stuck? I'll show you this card's hints, one at a time."
                  : 'Stuck on this card? Ask me. I give hints, not answers.'}
              </p>
            )}
            {entries.map((entry) => (
              <p key={entry.id} className={`sp-chat-msg sp-chat-${entry.from}`}>
                <span className="sr-only">{entry.from === 'tutor' ? 'Tutor: ' : 'You: '}</span>
                {entry.from === 'tutor' ? withCode(entry.text) : entry.text}
              </p>
            ))}
            {pending && <p className="sp-chat-msg sp-chat-tutor sp-chat-pending">Thinking…</p>}
          </div>
          {error && (
            <p className="sp-chat-error" role="alert">
              {error}
            </p>
          )}
          {scripted ? (
            <div className="sp-chat-hints">
              {/* Stays focusable while a hint is on its way: it is the panel's only control. */}
              <button
                ref={hint}
                type="button"
                className="pz-hint sp-chat-hint"
                aria-disabled={pending || undefined}
                onClick={() => {
                  if (!pending) send()
                }}
              >
                {hinted ? 'Next hint' : 'Show a hint'}
              </button>
            </div>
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
                  ? 'Questions on this card are free.'
                  : cardPoints !== null
                    ? `This card is now worth ${cardPoints} of ${CARD_POINTS} points.`
                    : `A question takes ${TUTOR_COST} points off this card. It keeps at least ${CARD_FLOOR} of ${CARD_POINTS}.`}
              </p>
            </>
          )}
          {upgrade && (
            <p id={upgradeId} className="sp-chat-upgrade">
              <Info aria-hidden className="sp-chat-upgrade-icon" />
              <span>{UPGRADE_NOTE}</span>
            </p>
          )}
          {/* Mounted with the panel, empty, so the words are read out when they arrive. */}
          <p className="sp-chat-note sp-chat-remaining" role="status">
            {remainingNote(remaining)}
          </p>
        </section>
      )}
    </>
  )
}

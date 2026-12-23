import { useEffect, useId, useRef, type ReactNode, type Ref } from 'react'
import { Check } from 'lucide-react'
import type { Puzzle } from '../puzzle'
import { StepTutorSlot } from './StepTutor'
import { useHintsPanelOpen } from './tutorStage'

export type StepStatus = 'answering' | 'correct' | 'incorrect' | 'reading'

export interface Primary {
  label: string
  enabled: boolean
  run: () => void
  /**
   * Given, a primary that is not enabled stays focusable (`aria-disabled`, not
   * `disabled`) and pressing it, or Mod+Enter, calls this instead of `run`.
   */
  blocked?: () => void
}

interface Props {
  status: StepStatus
  /** Shown under "Correct". */
  explanation: ReactNode
  primary: Primary
  /** Shown in the live region instead of the verdict text, e.g. what a hint said. */
  message?: ReactNode
  /** Sits left of the primary button, e.g. the hint button. */
  aside?: ReactNode
  /** The card's puzzle, whose own hints the tutor's hints panel walks. */
  puzzle?: Puzzle
  /** A quiet line under the verdict. */
  note?: ReactNode
  /** The Check / Continue button, for callers that need to move focus to it. */
  primaryButtonRef?: Ref<HTMLButtonElement>
  /** After "Not quite", e.g. "2 of 3 right". */
  score?: string
  /** The line under "Not quite", in place of the default one. */
  detail?: ReactNode
  /** A verdict that is not a check result, e.g. "Started over". Wins over everything else. */
  notice?: Notice
  /** A short-lived button left of the others, e.g. Undo after Start over. */
  undo?: Undo
  /** The Undo button, for the caller that moves focus to it. */
  undoButtonRef?: Ref<HTMLButtonElement>
  /** The check is running: the primary button shows "Checking…". */
  checking?: boolean
  /** Why the primary can't run yet, e.g. "Fill every gap first.". Wins over everything else. */
  reason?: ReactNode
}

export interface Undo {
  label: string
  run: () => void
  /** Focus or pointer arrived on (true) or left (false) the button, so its time can pause. */
  hold?: (reason: 'focus' | 'hover', on: boolean) => void
  /** Its time is paused: the button carries `is-paused`. */
  paused?: boolean
}

/** The board's wavy "Not quite" mark. */
function WavyIcon() {
  return (
    <svg
      className="sp-vicon sp-vicon-wavy"
      aria-hidden="true"
      focusable="false"
      width="22"
      height="22"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
    >
      <circle cx="12" cy="12" r="9" opacity=".55" />
      <path d="M7.5 10.6c1.5-1.4 3-1.4 4.5 0s3 1.4 4.5 0M7.5 14.4c1.5-1.4 3-1.4 4.5 0s3 1.4 4.5 0" />
    </svg>
  )
}

/** The PhoneUndo board's turn-back mark, for notices such as "Started over". */
function RestartIcon() {
  return (
    <svg
      className="sp-vicon sp-vicon-restart"
      aria-hidden="true"
      focusable="false"
      width="22"
      height="22"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M4 12a8 8 0 1 0 2.4-5.7" />
      <path d="M4 4.5v4h4" />
    </svg>
  )
}

export interface Notice {
  head: ReactNode
  explain?: ReactNode
  next?: ReactNode
}

const isMac = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform)
const modKey = isMac ? '⌘' : 'Ctrl'

/**
 * The bar under every card: the tutor robot and the verdict on the left, Check or Continue on the
 * right. Mod+Enter runs the primary action from anywhere on the page.
 */
export default function StepFooter({
  status,
  explanation,
  primary,
  message: messageProp,
  aside,
  puzzle,
  note,
  primaryButtonRef,
  score,
  detail,
  notice,
  undo,
  undoButtonRef,
  checking = false,
  reason,
}: Props) {
  // A puzzle's hint is shown and spoken by the hints panel while it is open, so it is said once.
  const hintsPanelOpen = useHintsPanelOpen()
  const message = puzzle && hintsPanelOpen ? undefined : messageProp
  const nextId = useId()
  const blocked = !primary.enabled && primary.blocked !== undefined
  const primaryRef = useRef(primary)
  useEffect(() => {
    primaryRef.current = primary
  }, [primary])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!(e.metaKey || e.ctrlKey) || e.key !== 'Enter' || e.defaultPrevented) return
      e.preventDefault()
      // A held key must not run on past what a check said, or through cards not yet read.
      if (e.repeat) return
      const p = primaryRef.current
      if (p.enabled) p.run()
      else p.blocked?.()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  return (
    <footer className={`sp-footer sp-footer-${status}`}>
      <div className="sp-footer-inner">
        <StepTutorSlot status={status} puzzle={puzzle} />
        <div className="sp-verdict" role="status" aria-live="polite">
          {reason ? null : notice ? (
            <RestartIcon />
          ) : status === 'correct' ? (
            <Check aria-hidden focusable="false" className="sp-vicon sp-verdict-icon" />
          ) : status === 'incorrect' && !message ? (
            <WavyIcon />
          ) : null}
          <div className="sp-vbody">
            {reason ? (
              <p className="sp-next sp-verdict-body">{reason}</p>
            ) : notice ? (
              <>
                <p className="sp-vhead sp-verdict-title">{notice.head}</p>
                {notice.explain ? <p className="sp-explain sp-verdict-body">{notice.explain}</p> : null}
                {notice.next ? <p className="sp-next sp-verdict-body">{notice.next}</p> : null}
              </>
            ) : (
              <>
                {status === 'correct' && (
                  <>
                    <p className="sp-vhead sp-verdict-title">Correct</p>
                    {explanation ? <div className="sp-explain sp-verdict-body">{explanation}</div> : null}
                  </>
                )}
                {status !== 'correct' && message ? (
                  <p className="sp-explain sp-verdict-body">{message}</p>
                ) : null}
                {status === 'incorrect' && !message && (
                  <>
                    <p className="sp-vhead sp-verdict-title">
                      Not quite{score ? <> <span className="sp-score">· {score}</span></> : null}
                    </p>
                    <p id={nextId} className="sp-next sp-verdict-body">
                      {detail ?? 'The marked parts need another look. Change them and check again.'}
                    </p>
                  </>
                )}
              </>
            )}
            {note ? <p className="sp-note">{note}</p> : null}
          </div>
        </div>
        <div className="sp-actions">
          {undo && (
            <button
              ref={undoButtonRef}
              type="button"
              className={`sp-undo ${undo.paused ? 'is-paused' : ''}`}
              onClick={undo.run}
              onFocus={() => undo.hold?.('focus', true)}
              onBlur={() => undo.hold?.('focus', false)}
              onMouseEnter={() => undo.hold?.('hover', true)}
              onMouseLeave={() => undo.hold?.('hover', false)}
            >
              {undo.label}
              <span className="pz-undo-timer" aria-hidden />
            </button>
          )}
          {aside}
          <button
            ref={primaryButtonRef}
            type="button"
            className={`sp-primary ${checking ? 'is-running' : ''}`}
            disabled={!primary.enabled && !blocked}
            aria-disabled={blocked || undefined}
            // After "Not quite", the line under it says what to do before checking again.
            aria-describedby={
              blocked && !reason && !notice && status === 'incorrect' && !message ? nextId : undefined
            }
            onClick={blocked ? primary.blocked : primary.run}
            // A held Enter would press again and again: Check, then Continue before the verdict is read.
            onKeyDown={(e) => {
              if (e.key === 'Enter' && e.repeat) e.preventDefault()
            }}
          >
            <span className="chk-label">{checking ? 'Checking…' : primary.label}</span>
            <kbd className="sp-kbd" aria-hidden>
              {modKey}+↵
            </kbd>
          </button>
        </div>
      </div>
    </footer>
  )
}

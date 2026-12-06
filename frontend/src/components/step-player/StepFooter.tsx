import { useEffect, useRef, type ReactNode, type Ref } from 'react'
import { Check } from 'lucide-react'

export type StepStatus = 'answering' | 'correct' | 'incorrect' | 'reading'

export interface Primary {
  label: string
  enabled: boolean
  run: () => void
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
  undo?: { label: string; run: () => void }
  /** The check is running: the primary button shows "Checking…". */
  checking?: boolean
}

export interface Notice {
  head: ReactNode
  explain?: ReactNode
  next?: ReactNode
}

const isMac = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform)
const modKey = isMac ? '⌘' : 'Ctrl'

/**
 * The bar under every card: the verdict on the left, Check or Continue on the
 * right. Mod+Enter runs the primary action from anywhere on the page.
 */
export default function StepFooter({
  status,
  explanation,
  primary,
  message,
  aside,
  note,
  primaryButtonRef,
  score,
  detail,
  notice,
  undo,
  checking = false,
}: Props) {
  const primaryRef = useRef(primary)
  useEffect(() => {
    primaryRef.current = primary
  }, [primary])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!(e.metaKey || e.ctrlKey) || e.key !== 'Enter' || e.defaultPrevented) return
      e.preventDefault()
      if (primaryRef.current.enabled) primaryRef.current.run()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  return (
    <footer className={`sp-footer sp-footer-${status}`}>
      <div className="sp-footer-inner">
        <div className="sp-verdict" role="status" aria-live="polite">
          {notice ? (
            <>
              <p className="sp-vhead sp-verdict-title">{notice.head}</p>
              {notice.explain ? <p className="sp-explain sp-verdict-body">{notice.explain}</p> : null}
              {notice.next ? <p className="sp-next sp-verdict-body">{notice.next}</p> : null}
            </>
          ) : (
            <>
              {status === 'correct' && (
                <>
                  <p className="sp-vhead sp-verdict-title">
                    <Check aria-hidden className="sp-verdict-icon" /> Correct
                  </p>
                  {explanation ? <div className="sp-explain sp-verdict-body">{explanation}</div> : null}
                </>
              )}
              {status !== 'correct' && message ? <p className="sp-explain sp-verdict-body">{message}</p> : null}
              {status === 'incorrect' && !message && (
                <>
                  <p className="sp-vhead sp-verdict-title">
                    Not quite{score ? <> <span className="sp-score">· {score}</span></> : null}
                  </p>
                  <p className="sp-next sp-verdict-body">
                    {detail ?? 'The marked parts need another look. Change them and check again.'}
                  </p>
                </>
              )}
            </>
          )}
          {note ? <p className="sp-note">{note}</p> : null}
        </div>
        <div className="sp-actions">
          {undo && (
            <button type="button" className="sp-undo" onClick={undo.run}>
              {undo.label}
              <span className="pz-undo-timer" aria-hidden />
            </button>
          )}
          {aside}
          <button
            ref={primaryButtonRef}
            type="button"
            className={`sp-primary ${checking ? 'is-running' : ''}`}
            disabled={!primary.enabled}
            onClick={primary.run}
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

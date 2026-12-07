import { useEffect, useRef, type ReactNode, type Ref } from 'react'
import { Check } from 'lucide-react'
import { StepTutorSlot } from './StepTutor'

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
  message,
  aside,
  note,
  primaryButtonRef,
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
        <StepTutorSlot status={status} />
        <div className="sp-verdict" role="status" aria-live="polite">
          {status === 'correct' && (
            <>
              <p className="sp-verdict-title">
                <Check aria-hidden className="sp-verdict-icon" /> Correct
              </p>
              {explanation ? <div className="sp-verdict-body">{explanation}</div> : null}
            </>
          )}
          {status !== 'correct' && message ? <p className="sp-verdict-body">{message}</p> : null}
          {status === 'incorrect' && !message && (
            <>
              <p className="sp-verdict-title">Not quite</p>
              <p className="sp-verdict-body">
                The marked parts need another look. Change them and check again.
              </p>
            </>
          )}
          {note ? <p className="sp-note">{note}</p> : null}
        </div>
        {aside}
        <button ref={primaryButtonRef} type="button" className="sp-primary" disabled={!primary.enabled} onClick={primary.run}>
          {primary.label}
          <kbd className="sp-kbd" aria-hidden>
            {modKey}+↵
          </kbd>
        </button>
      </div>
    </footer>
  )
}

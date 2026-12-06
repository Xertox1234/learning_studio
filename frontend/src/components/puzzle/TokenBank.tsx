import { useEffect, useId, useRef, useState, useSyncExternalStore } from 'react'
import type { PuzzleStore } from './puzzleStore'
import { isTyping } from './isTyping'

interface Props {
  store: PuzzleStore
  locked: boolean
  /** Number keys, badges and the key legend. Off unless the wrapper turns them on. */
  shortcuts?: boolean
}

const MAX_KEYS = 9

/** The pieces a learner taps to fill the slots. A used piece stays in place, dimmed. */
export default function TokenBank({ store, locked, shortcuts = false }: Props) {
  const snap = useSyncExternalStore(store.subscribe, store.getSnapshot)
  const labelId = useId()
  const used = store.usedTokenIds()
  const tried = new Set(snap.tried)
  const available = store.tokens.filter((t) => !used.has(t.id))
  const keyCount = Math.min(available.length, MAX_KEYS)
  const keyActive = shortcuts && !locked

  // Whether a typed gap has focus, which switches the legend.
  const [typing, setTyping] = useState(false)
  const root = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!shortcuts) return
    // Only this card's gaps count: another card on the page has its own legend.
    const onIn = (e: FocusEvent) =>
      setTyping(
        e.target instanceof Element &&
          e.target.matches('.pz-field') &&
          e.target.closest('.pz-puzzle') === (root.current?.closest('.pz-puzzle') ?? null),
      )
    const onOut = () => setTyping(false)
    document.addEventListener('focusin', onIn)
    document.addEventListener('focusout', onOut)
    return () => {
      document.removeEventListener('focusin', onIn)
      document.removeEventListener('focusout', onOut)
    }
  }, [shortcuts])

  // The listener reads the latest pieces without being re-attached on every change.
  const availableRef = useRef(available)
  useEffect(() => {
    availableRef.current = available
  })

  useEffect(() => {
    if (!keyActive) return
    const onKey = (e: KeyboardEvent) => {
      if (!/^[1-9]$/.test(e.key)) return
      if (e.repeat || e.metaKey || e.ctrlKey || e.altKey || e.defaultPrevented || isTyping(e.target)) {
        return
      }
      const token = availableRef.current[Number(e.key) - 1]
      if (!token) return
      e.preventDefault()
      store.place(token.id)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [keyActive, store])

  const armedId = snap.armed ? snap.slots[snap.armed.slot]?.[snap.armed.index] : undefined
  const armedText = armedId === undefined ? null : store.tokenText(armedId).trim()

  let legend: string | null = null
  if (shortcuts && typing) legend = 'Typing · Esc to go back to pieces'
  else if (keyActive && keyCount > 0) {
    legend = `Press 1 to ${keyCount} to fill the next gap, Backspace to take the last piece back, H for a hint.`
  }

  return (
    <div className="pz-bank-wrap" ref={root}>
      <span id={labelId} className="pz-bank-label">
        Pieces
      </span>
      <div className="pz-bank" role="group" aria-labelledby={labelId}>
        {store.tokens.map((t) => {
          const isUsed = used.has(t.id)
          const wasTried = !isUsed && tried.has(t.id)
          const label = t.text.trim()
          const key = keyActive && !isUsed ? available.indexOf(t) + 1 : 0
          const hasKey = key >= 1 && key <= MAX_KEYS
          return (
            <button
              key={t.id}
              type="button"
              className={`pz-token ${isUsed ? 'pz-token-used' : ''}`}
              // aria-disabled, not disabled: a disabled button drops keyboard focus.
              aria-disabled={isUsed || locked}
              aria-label={isUsed ? `${label} (placed)` : `Place ${label}${wasTried ? ' (already tried)' : ''}`}
              aria-keyshortcuts={hasKey ? String(key) : undefined}
              onClick={() => {
                if (!isUsed && !locked) store.place(t.id)
              }}
            >
              {hasKey && (
                <span className="pz-key" aria-hidden>
                  {key}
                </span>
              )}
              {label}
              {wasTried && <span className="pz-tried">tried</span>}
            </button>
          )
        })}
      </div>
      {legend && <p className="pz-keys">{legend}</p>}
      <p className="pz-touch-hint" role="status">
        {armedText !== null && (
          <>
            Tap <code>{armedText}</code> again to take it out
          </>
        )}
      </p>
    </div>
  )
}

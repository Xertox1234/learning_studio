import { useSyncExternalStore } from 'react'
import type { PuzzleStore } from './puzzleStore'

interface Props {
  store: PuzzleStore
  locked: boolean
}

/** The pieces a learner taps to fill the slots. A used piece stays in place, dimmed. */
export default function TokenBank({ store, locked }: Props) {
  useSyncExternalStore(store.subscribe, store.getSnapshot)
  const used = store.usedTokenIds()

  return (
    <div className="pz-bank" role="group" aria-label="Pieces to place">
      {store.tokens.map((t) => {
        const isUsed = used.has(t.id)
        const label = t.text.trim()
        return (
          <button
            key={t.id}
            type="button"
            className={`pz-token ${isUsed ? 'pz-token-used' : ''}`}
            // aria-disabled, not disabled: a disabled button drops keyboard focus.
            aria-disabled={isUsed || locked}
            aria-label={isUsed ? `${label} (placed)` : `Place ${label}`}
            onClick={() => {
              if (!isUsed && !locked) store.place(t.id)
            }}
          >
            {label}
          </button>
        )
      })}
    </div>
  )
}

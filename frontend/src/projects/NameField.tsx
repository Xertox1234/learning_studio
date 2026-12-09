import { useId, useRef, useState } from 'react'
import type { FormEvent, KeyboardEvent } from 'react'

const secondaryButton =
  'rounded-lg bg-wash px-2 py-1 text-sm font-medium text-strong transition-colors hover:bg-wash-strong focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus disabled:opacity-50'

type Props = {
  label: string
  initial?: string
  /** Resolves to the server's sentence when it refuses, or null when it accepted. */
  onSubmit: (name: string) => Promise<string | null>
  /** Called after an accepted submit, after Escape, after Cancel, and for an unchanged name. */
  onClose: () => void
}

/** A small inline form: Enter saves, Escape cancels, a refusal stays on screen beside the field. */
export default function NameField({ label, initial = '', onSubmit, onClose }: Props) {
  const [draft, setDraft] = useState(initial)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const submitting = useRef(false)
  const input = useRef<HTMLInputElement>(null)
  const errorId = useId()

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (submitting.current) return
    const name = draft.trim()
    if (initial !== '' && name === initial) {
      onClose()
      return
    }
    submitting.current = true
    setBusy(true)
    const refusal = await onSubmit(name)
    if (refusal === null) {
      onClose()
      return
    }
    submitting.current = false
    setBusy(false)
    setError(refusal)
    input.current?.focus()
  }

  function onKeyDown(event: KeyboardEvent) {
    if (event.key === 'Escape') {
      event.stopPropagation()
      onClose()
    }
  }

  return (
    <form
      className="flex min-w-0 flex-wrap items-center gap-2"
      onSubmit={(e) => void submit(e)}
      onKeyDown={onKeyDown}
    >
      <label className="flex min-w-0 flex-1 flex-col gap-1 text-xs text-default">
        {label}
        <input
          autoFocus
          value={draft}
          onChange={(e) => {
            setDraft(e.target.value)
            setError(null)
          }}
          ref={input}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? errorId : undefined}
          className="min-w-0 rounded-lg border border-edge-strong bg-canvas px-2 py-1 text-sm text-strong focus-visible:outline-2 focus-visible:outline-focus"
        />
      </label>
      <button type="submit" className={secondaryButton} disabled={busy}>
        Save
      </button>
      <button type="button" className={secondaryButton} onClick={onClose}>
        Cancel
      </button>
      {error && (
        <p id={errorId} role="alert" className="w-full text-sm text-danger">
          {error}
        </p>
      )}
    </form>
  )
}

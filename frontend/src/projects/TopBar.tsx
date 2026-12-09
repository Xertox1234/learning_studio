import { useEffect, useRef, useState } from 'react'
import type { MouseEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import NameField from './NameField'
import type { SaveState } from './useProject'

const secondaryButton =
  'rounded-lg bg-wash px-3 py-1 text-sm font-medium text-strong transition-colors hover:bg-wash-strong focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus'

const SAVE_LABEL = { saved: 'Saved', saving: 'Saving…', failed: 'Not saved' } as const

type Props = {
  name: string
  save: SaveState
  onRename: (name: string) => Promise<string | null>
  onRetry: () => void
  onFlush: () => Promise<void>
}

export default function TopBar({ name, save, onRename, onRetry, onFlush }: Props) {
  const navigate = useNavigate()
  const [renaming, setRenaming] = useState(false)
  const leaving = useRef(false)
  const focusRename = useRef(false)
  const focusAfterRetry = useRef(false) // Try again was pressed; it goes away once the retry starts
  const retryButton = useRef<HTMLButtonElement>(null)

  // A save that fails after the learner has left cannot be shown, so the back link waits for it.
  useEffect(() => {
    if (!leaving.current) return
    if (save.state === 'saved') {
      leaving.current = false
      navigate('/projects')
    } else if (save.state === 'failed') {
      leaving.current = false
      retryButton.current?.focus()
    }
  }, [save.state, navigate])

  useEffect(() => {
    if (focusAfterRetry.current && save.state !== 'failed') {
      focusAfterRetry.current = false
      document.querySelector<HTMLElement>('[data-rename-project]')?.focus()
    }
  }, [save.state])

  useEffect(() => {
    if (!renaming && focusRename.current) {
      focusRename.current = false
      document.querySelector<HTMLElement>('[data-rename-project]')?.focus()
    }
  }, [renaming])

  function onBack(event: MouseEvent) {
    if (
      save.state === 'saved' ||
      event.defaultPrevented ||
      event.button !== 0 ||
      event.metaKey ||
      event.ctrlKey ||
      event.shiftKey ||
      event.altKey
    )
      return
    event.preventDefault()
    // Pending saves are sent and waited for; a failed one is tried again first. If it fails
    // again the learner stays, with the reason and Try again in front of them.
    leaving.current = true
    if (save.state === 'failed') onRetry()
    else void onFlush()
  }

  const failedText = save.state === 'failed' && save.error ? `. ${save.error}` : ''

  return (
    <header className="flex flex-wrap items-center gap-x-4 gap-y-1 border-b border-edge bg-panel px-3 py-2">
      <Link
        to="/projects"
        onClick={onBack}
        className="inline-flex min-h-11 items-center rounded px-1 text-sm text-default hover:underline focus-visible:outline-2 focus-visible:outline-focus md:min-h-0 md:px-0"
      >
        My projects
      </Link>
      <div className="min-w-0 flex-1">
        {renaming ? (
          <NameField
            label="Project name"
            initial={name}
            onSubmit={onRename}
            onClose={() => {
              focusRename.current = true
              setRenaming(false)
            }}
          />
        ) : (
          <button
            type="button"
            data-rename-project
            aria-label={`Rename ${name}`}
            onClick={() => setRenaming(true)}
            className="max-w-full truncate rounded px-2 py-1 text-left text-base font-semibold text-strong hover:bg-wash focus-visible:outline-2 focus-visible:outline-focus"
          >
            {name}
          </button>
        )}
      </div>
      <div className="flex items-center gap-2">
        {/* Shown, not announced: "Saved" after every autosave would be noise. A failure is announced below. */}
        <span role="status" aria-live="off" className={`text-sm ${save.state === 'failed' ? 'text-danger' : 'text-muted'}`}>
          {SAVE_LABEL[save.state]}
          {failedText}
        </span>
        <p data-testid="save-alert" aria-live="assertive" aria-atomic="true" className="sr-only">
          {save.state === 'failed' ? `${SAVE_LABEL.failed}${failedText}` : ''}
        </p>
        {save.state === 'failed' && (
          <button
            type="button"
            ref={retryButton}
            className={secondaryButton}
            onClick={() => {
              focusAfterRetry.current = true
              onRetry()
            }}
          >
            Try again
          </button>
        )}
      </div>
    </header>
  )
}

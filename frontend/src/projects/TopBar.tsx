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

  // A save that fails after the learner has left cannot be shown, so the back link waits for it.
  useEffect(() => {
    if (!leaving.current) return
    if (save.state === 'saved') {
      leaving.current = false
      navigate('/projects')
    } else if (save.state === 'failed') leaving.current = false
  }, [save.state, navigate])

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
    // A failed save stays where the learner can see it; a pending one is waited for.
    leaving.current = save.state === 'saving'
    void onFlush()
  }

  return (
    <header className="flex flex-wrap items-center gap-x-4 gap-y-1 border-b border-edge bg-panel px-3 py-2">
      <Link
        to="/projects"
        onClick={onBack}
        className="rounded text-sm text-default hover:underline focus-visible:outline-2 focus-visible:outline-focus"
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
        <span role="status" aria-live={save.state === 'saving' ? 'off' : 'polite'} className={`text-sm ${save.state === 'failed' ? 'text-danger' : 'text-muted'}`}>
          {SAVE_LABEL[save.state]}
          {save.state === 'failed' && save.error ? `. ${save.error}` : ''}
        </span>
        {save.state === 'failed' && (
          <button type="button" className={secondaryButton} onClick={onRetry}>
            Try again
          </button>
        )}
      </div>
    </header>
  )
}

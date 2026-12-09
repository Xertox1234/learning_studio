import { useEffect, useRef, useState } from 'react'
import { useModalFocus } from '../forum/hooks/useModalFocus'
import NameField from './NameField'
import type { ProjectFile } from './types'

const smallButton =
  'min-h-11 rounded px-3 py-1 text-xs text-muted hover:bg-wash hover:text-strong focus-visible:outline-2 focus-visible:outline-focus md:min-h-0 md:px-1.5'
const secondaryButton =
  'rounded-lg bg-wash px-3 py-2 text-sm font-medium text-strong transition-colors hover:bg-wash-strong focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus disabled:opacity-50'
const dangerButton =
  'rounded-lg border border-danger bg-panel px-3 py-2 text-sm font-medium text-danger transition-colors hover:bg-danger-wash focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus aria-disabled:opacity-50'

function DeleteFileDialog({
  name,
  onConfirm,
  onCancel,
  busy,
  error,
}: {
  name: string
  onConfirm: () => void
  onCancel: () => void
  busy: boolean
  error: string | null
}) {
  const dialogRef = useRef<HTMLDivElement>(null)
  useModalFocus(true, dialogRef, onCancel)
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-footer/75 p-4" onClick={onCancel}>
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="delete-file-title"
        className="w-full max-w-sm rounded-lg border border-edge bg-panel p-6"
        onClick={(e) => e.stopPropagation()}
      >
        <h2 id="delete-file-title" className="mb-4 text-lg font-semibold text-strong">
          Delete {name}?
        </h2>
        {error && (
          <p role="alert" className="mb-4 text-sm text-danger">
            {error}
          </p>
        )}
        <div className="flex justify-end gap-2">
          <button type="button" data-autofocus className={secondaryButton} onClick={onCancel}>
            Cancel
          </button>
          {/* aria-disabled, not disabled: a disabled button drops focus out of the dialog. */}
          <button
            type="button"
            className={dangerButton}
            aria-disabled={busy || undefined}
            onClick={() => {
              if (!busy) onConfirm()
            }}
          >
            Delete
          </button>
        </div>
      </div>
    </div>
  )
}

type Props = {
  files: ProjectFile[]
  activeId: number | null
  expanded: boolean
  // Left out on a phone, where the pane switcher already does this job.
  onToggle?: () => void
  onOpen: (fileId: number) => void
  onAdd: (name: string) => Promise<string | null>
  onRename: (fileId: number, name: string) => Promise<string | null>
  onRemove: (fileId: number) => Promise<string | null>
}

export default function FileList({ files, activeId, expanded, onToggle, onOpen, onAdd, onRename, onRemove }: Props) {
  const [adding, setAdding] = useState(false)
  const [renamingId, setRenamingId] = useState<number | null>(null)
  const [deleting, setDeleting] = useState<ProjectFile | null>(null)
  const [deleteBusy, setDeleteBusy] = useState(false)
  const [deleteError, setDeleteError] = useState<string | null>(null)
  const deleteInFlight = useRef(false)
  // Where focus goes once the control that had it is gone.
  const focusNext = useRef<{ add: true } | { renameId: number } | null>(null)

  useEffect(() => {
    const target = focusNext.current
    if (!target) return
    focusNext.current = null
    const selector = 'add' in target ? '[data-add-file]' : `[data-rename-id="${target.renameId}"]`
    document.querySelector<HTMLElement>(selector)?.focus()
  }, [adding, renamingId, deleting])

  function closeAdd() {
    focusNext.current = { add: true }
    setAdding(false)
  }

  function closeRename() {
    if (renamingId !== null) focusNext.current = { renameId: renamingId }
    setRenamingId(null)
  }

  function closeDialog() {
    if (!deleteBusy) {
      setDeleting(null)
      setDeleteError(null)
    }
  }

  async function confirmDelete() {
    if (!deleting || deleteInFlight.current) return
    deleteInFlight.current = true
    setDeleteBusy(true)
    const refusal = await onRemove(deleting.id)
    deleteInFlight.current = false
    setDeleteBusy(false)
    if (refusal === null) {
      focusNext.current = { add: true }
      setDeleting(null)
      setDeleteError(null)
    } else {
      setDeleteError(refusal)
    }
  }

  return (
    <section aria-label="Files" className="flex h-full min-h-0 flex-col border-edge bg-panel md:border-r">
      <div className="flex items-center justify-between gap-2 border-b border-edge px-2 py-2">
        {onToggle ? (
          <button
            type="button"
            aria-expanded={expanded}
            aria-controls="file-panel"
            onClick={onToggle}
            className="rounded px-2 py-1 text-sm font-semibold text-strong hover:bg-wash focus-visible:outline-2 focus-visible:outline-focus"
          >
            Files
          </button>
        ) : (
          <span className="px-2 py-1 text-sm font-semibold text-strong">Files</span>
        )}
        {expanded && (
          <button
            type="button"
            data-add-file
            className={smallButton}
            onClick={() => {
              setAdding(true)
            }}
          >
            Add file
          </button>
        )}
      </div>
      <div id="file-panel" hidden={!expanded} className="min-h-0 flex-1 overflow-y-auto p-2">
        {adding && (
          <div className="mb-2">
            <NameField label="File name" onSubmit={onAdd} onClose={closeAdd} />
          </div>
        )}
        <ul className="space-y-1">
          {files.map((file) => (
            <li key={file.id}>
              {renamingId === file.id ? (
                <NameField
                  label={`Rename ${file.name}`}
                  initial={file.name}
                  onSubmit={(name) => onRename(file.id, name)}
                  onClose={closeRename}
                />
              ) : (
                <div
                  className={`flex items-center gap-1 rounded border-l-2 ${
                    file.id === activeId ? 'border-accent bg-wash font-semibold' : 'border-transparent'
                  }`}
                >
                  <button
                    type="button"
                    aria-current={file.id === activeId ? 'true' : undefined}
                    onClick={() => onOpen(file.id)}
                    className="min-w-0 flex-1 truncate rounded px-2 py-1 text-left text-sm text-strong hover:bg-wash focus-visible:outline-2 focus-visible:outline-focus"
                  >
                    {file.name}
                  </button>
                  <button
                    type="button"
                    className={smallButton}
                    data-rename-id={file.id}
                    aria-label={`Rename ${file.name}`}
                    onClick={() => setRenamingId(file.id)}
                  >
                    Rename
                  </button>
                  <button
                    type="button"
                    className={smallButton}
                    aria-label={`Delete ${file.name}`}
                    onClick={() => setDeleting(file)}
                  >
                    Delete
                  </button>
                </div>
              )}
            </li>
          ))}
        </ul>
      </div>
      {deleting && (
        <DeleteFileDialog
          name={deleting.name}
          onConfirm={() => void confirmDelete()}
          onCancel={closeDialog}
          busy={deleteBusy}
          error={deleteError}
        />
      )}
    </section>
  )
}

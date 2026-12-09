import { useEffect, useRef, useState } from 'react'
import type { FormEvent, KeyboardEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { createProject, deleteProject, listProjects, renameProject } from './api'
import { useModalFocus } from '../forum/hooks/useModalFocus'
import type { ProjectSummary } from './types'

const MINUTE = 60_000
const HOUR = 60 * MINUTE
const DAY = 24 * HOUR

function plural(n: number, unit: string): string {
  return `${n} ${unit}${n === 1 ? '' : 's'} ago`
}

/** "Changed 5 minutes ago" for the last week, then "Changed on 8 Nov 2026". */
function changedLabel(iso: string): string {
  const age = Date.now() - new Date(iso).getTime()
  if (age < MINUTE) return 'Changed just now'
  if (age < HOUR) return `Changed ${plural(Math.floor(age / MINUTE), 'minute')}`
  if (age < DAY) return `Changed ${plural(Math.floor(age / HOUR), 'hour')}`
  if (age < 7 * DAY) return `Changed ${plural(Math.floor(age / DAY), 'day')}`
  const date = new Date(iso).toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  })
  return `Changed on ${date}`
}

const newestFirst = (a: ProjectSummary, b: ProjectSummary) =>
  new Date(b.updated_at).getTime() - new Date(a.updated_at).getTime()

const secondaryButton =
  'rounded-lg bg-wash px-3 py-2 text-sm font-medium text-strong transition-colors hover:bg-wash-strong focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus disabled:opacity-50'
const dangerButton =
  'rounded-lg border border-danger bg-panel px-3 py-2 text-sm font-medium text-danger transition-colors hover:bg-danger-wash focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus aria-disabled:opacity-50'

function DeleteDialog({
  name,
  onConfirm,
  onCancel,
  busy,
}: {
  name: string
  onConfirm: () => void
  onCancel: () => void
  busy: boolean
}) {
  const dialogRef = useRef<HTMLDivElement>(null)
  useModalFocus(true, dialogRef, onCancel)
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-footer/75 p-4"
      onClick={onCancel}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="delete-project-title"
        aria-describedby="delete-project-name"
        className="w-full max-w-sm rounded-lg border border-edge bg-panel p-6"
        onClick={(e) => e.stopPropagation()}
      >
        <h2 id="delete-project-title" className="mb-4 text-lg font-semibold text-strong">
          Delete this project and its files?
        </h2>
        <p id="delete-project-name" className="mb-4 break-words text-default">
          {name}
        </p>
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

export default function ProjectsPage() {
  const navigate = useNavigate()
  const [projects, setProjects] = useState<ProjectSummary[] | null>(null)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [actionError, setActionError] = useState<string | null>(null)
  const [creating, setCreating] = useState(false)
  const [renamingId, setRenamingId] = useState<number | null>(null)
  const [draft, setDraft] = useState('')
  const [renameError, setRenameError] = useState<string | null>(null)
  const [deleting, setDeleting] = useState<ProjectSummary | null>(null)
  const [deleteBusy, setDeleteBusy] = useState(false)
  const focusRenameFor = useRef<number | null>(null)
  const [renameBusy, setRenameBusy] = useState(false)
  const headingRef = useRef<HTMLHeadingElement>(null)
  const deletedOne = useRef(false)
  const deleteInFlight = useRef(false)
  const renameInput = useRef<HTMLInputElement>(null)

  useEffect(() => {
    const previous = document.title
    document.title = 'My projects | Learning Studio'
    return () => {
      document.title = previous
    }
  }, [])

  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    let cancelled = false
    void listProjects().then((result) => {
      if (cancelled) return
      if (result.ok) setProjects([...result.data].sort(newestFirst))
      else setLoadError(result.error)
    })
    return () => {
      cancelled = true
    }
  }, [attempt])

  function retry() {
    setLoadError(null)
    setProjects(null)
    setAttempt((n) => n + 1)
    // Try again is about to disappear with the error; keep focus on the page.
    headingRef.current?.focus()
  }

  // After a delete the row (and its button) is gone, so focus goes to the heading.
  useEffect(() => {
    if (deletedOne.current && !deleting) {
      deletedOne.current = false
      headingRef.current?.focus()
    }
  }, [deleting])

  async function handleCreate() {
    setCreating(true)
    setActionError(null)
    const result = await createProject()
    setCreating(false)
    if (result.ok) navigate(`/projects/${result.data.id}`)
    else setActionError(result.error)
  }

  // After the rename field closes, focus goes back to that row's Rename button.
  useEffect(() => {
    if (renamingId === null && focusRenameFor.current !== null) {
      const id = focusRenameFor.current
      focusRenameFor.current = null
      document.querySelector<HTMLElement>(`[data-rename-id="${id}"]`)?.focus()
    }
  }, [renamingId, projects])

  function startRename(project: ProjectSummary) {
    setRenamingId(project.id)
    setDraft(project.name)
    setRenameError(null)
  }

  function cancelRename() {
    focusRenameFor.current = renamingId
    setRenamingId(null)
    setRenameError(null)
  }

  async function submitRename(event: FormEvent, project: ProjectSummary) {
    event.preventDefault()
    if (renameBusy) return
    const name = draft.trim()
    if (name === project.name) {
      cancelRename()
      return
    }
    setRenameBusy(true)
    const result = await renameProject(project.id, draft)
    setRenameBusy(false)
    if (!result.ok) {
      setRenameError(result.error)
      renameInput.current?.focus()
      return
    }
    const { name: newName, updated_at } = result.data
    setProjects(
      (list) =>
        list &&
        list
          .map((p) => (p.id === project.id ? { ...p, name: newName, updated_at } : p))
          .sort(newestFirst),
    )
    cancelRename()
  }

  function onRenameKey(event: KeyboardEvent) {
    if (event.key === 'Escape') {
      event.stopPropagation()
      cancelRename()
    }
  }

  function closeDialog() {
    // useModalFocus returns focus to the button that opened the dialog.
    if (!deleteBusy) setDeleting(null)
  }

  async function confirmDelete() {
    if (!deleting || deleteInFlight.current) return
    deleteInFlight.current = true
    setDeleteBusy(true)
    const result = await deleteProject(deleting.id)
    deleteInFlight.current = false
    setDeleteBusy(false)
    if (result.ok) {
      const id = deleting.id
      setProjects((list) => list && list.filter((p) => p.id !== id))
      setActionError(null)
      deletedOne.current = true
    } else {
      setActionError(result.error)
    }
    setDeleting(null)
  }

  return (
    <div className="bg-canvas">
      <div className="container-custom py-8">
        <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
          <h1 ref={headingRef} tabIndex={-1} className="text-4xl font-medium tracking-tight text-strong focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus">My projects</h1>
          <button
            type="button"
            onClick={() => void handleCreate()}
            disabled={creating}
            className="rounded-lg bg-go px-4 py-2 font-medium text-on-go transition-colors hover:bg-go-hover active:bg-go-press focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus disabled:opacity-50"
          >
            New project
          </button>
        </div>

        {actionError && (
          <p role="alert" className="mb-4 rounded-lg bg-danger-wash p-3 text-sm text-danger">
            {actionError}
          </p>
        )}

        {loadError && (
          <div role="alert" className="rounded-lg bg-danger-wash p-4 text-danger">
            <p className="mb-3">{loadError}</p>
            <button type="button" className={secondaryButton} onClick={retry}>
              Try again
            </button>
          </div>
        )}

        {!loadError && projects === null && (
          <p role="status" className="text-muted">
            Loading your projects…
          </p>
        )}

        {projects !== null && projects.length === 0 && (
          <p className="text-default">You have no projects yet.</p>
        )}

        {projects !== null && projects.length > 0 && (
          <ul className="space-y-3">
            {projects.map((project) => (
              <li
                key={project.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-edge bg-panel p-4"
              >
                {renamingId === project.id ? (
                  <form
                    className="flex min-w-0 flex-1 flex-wrap items-center gap-2"
                    onSubmit={(e) => void submitRename(e, project)}
                  >
                    <label className="flex min-w-0 flex-1 flex-col gap-1 text-sm text-default">
                      Project name
                      <input
                        autoFocus
                        value={draft}
                        onChange={(e) => {
                          setDraft(e.target.value)
                          setRenameError(null)
                        }}
                        onKeyDown={onRenameKey}
                        ref={renameInput}
                        aria-invalid={renameError ? true : undefined}
                        aria-describedby={renameError ? 'rename-project-error' : undefined}
                        className="rounded-lg border border-edge-strong bg-canvas px-3 py-2 text-strong focus-visible:outline-2 focus-visible:outline-focus"
                      />
                    </label>
                    <button type="submit" className={secondaryButton} disabled={renameBusy}>
                      Save
                    </button>
                    <button type="button" className={secondaryButton} onClick={cancelRename}>
                      Cancel
                    </button>
                    {renameError && (
                      <p id="rename-project-error" role="alert" className="w-full text-sm text-danger">
                        {renameError}
                      </p>
                    )}
                  </form>
                ) : (
                  <>
                    <div className="min-w-0">
                      <Link
                        to={`/projects/${project.id}`}
                        className="text-lg font-semibold text-strong hover:underline"
                      >
                        {project.name}
                      </Link>
                      <p className="text-sm text-muted">{changedLabel(project.updated_at)}</p>
                    </div>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        className={secondaryButton}
                        aria-label={`Rename ${project.name}`}
                        data-rename-id={project.id}
                        onClick={() => startRename(project)}
                      >
                        Rename
                      </button>
                      <button
                        type="button"
                        className={dangerButton}
                        aria-label={`Delete ${project.name}`}
                        onClick={() => setDeleting(project)}
                      >
                        Delete
                      </button>
                    </div>
                  </>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>

      {deleting && (
        <DeleteDialog
          name={deleting.name}
          onConfirm={() => void confirmDelete()}
          onCancel={closeDialog}
          busy={deleteBusy}
        />
      )}
    </div>
  )
}

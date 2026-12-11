import { useEffect, useRef, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import CodePane from './CodePane'
import EditorTabs, { PANEL_ID, tabDomId } from './EditorTabs'
import FileList from './FileList'
import PreviewPane from './PreviewPane'
import TopBar from './TopBar'
import { useIsDesktop } from './useIsDesktop'
import { useProject } from './useProject'

type Pane = 'files' | 'code' | 'preview'
const PANES: { id: Pane; label: string }[] = [
  { id: 'files', label: 'Files' },
  { id: 'code', label: 'Code' },
  { id: 'preview', label: 'Preview' },
]

const SITE = 'Learning Studio'

function Notice({ children }: { children: string }) {
  return (
    <main className="flex h-dvh flex-col items-center justify-center gap-3 bg-canvas p-6 text-default">
      <h1 className="sr-only">Project</h1>
      <p>{children}</p>
      <Link to="/projects" className="text-strong underline focus-visible:outline-2 focus-visible:outline-focus">
        My projects
      </Link>
    </main>
  )
}

function Workspace({ id }: { id: number }) {
  const p = useProject(id)
  const [filesExpanded, setFilesExpanded] = useState(true)
  const desktop = useIsDesktop()
  const [pane, setPane] = useState<Pane>('code')
  const hide = (id: Pane) => !desktop && pane !== id
  const [indexError, setIndexError] = useState<string | null>(null)
  const hasIndex = p.project?.files.some((f) => f.name.toLowerCase() === 'index.html') ?? false
  // Once index.html exists an old refusal is over; it must not come back if the file is deleted later.
  if (hasIndex && indexError !== null) setIndexError(null)
  // A route change lands on the page's heading, once, when the project first appears.
  const headingRef = useRef<HTMLHeadingElement>(null)
  const arrived = useRef(false)
  useEffect(() => {
    if (p.status !== 'ready') {
      arrived.current = false
      return
    }
    if (arrived.current) return
    arrived.current = true
    headingRef.current?.focus()
  }, [p.status])

  const projectName = p.project?.name
  useEffect(() => {
    if (!projectName) return
    const previous = document.title
    document.title = `${projectName} | ${SITE}`
    return () => {
      document.title = previous
    }
  }, [projectName])

  // Choosing a file on a phone hides the Files pane, with focus inside it: move focus to the editor panel.
  const focusPanelRef = useRef(false)
  useEffect(() => {
    if (focusPanelRef.current && pane === 'code') {
      focusPanelRef.current = false
      document.getElementById(PANEL_ID)?.focus()
    }
  }, [pane])

  if (p.status === 'loading') {
    return (
      <main className="flex h-dvh items-center justify-center bg-canvas">
        <h1 className="sr-only">Project</h1>
        <p role="status" className="text-muted">
          Loading your project…
        </p>
      </main>
    )
  }
  if (p.status === 'missing') return <Notice>This project does not exist.</Notice>
  if (p.status === 'error' || !p.project) return <Notice>This project could not be loaded. Reload the page to try again.</Notice>

  const files = p.project.files
  const openFiles = p.openIds.flatMap((fileId) => files.find((f) => f.id === fileId) ?? [])
  const columns = filesExpanded ? 'md:grid-cols-[240px_minmax(0,1fr)_40%]' : 'md:grid-cols-[3.5rem_minmax(0,1fr)_40%]'

  return (
    <main className="flex h-dvh flex-col overflow-hidden bg-canvas">
      <h1 ref={headingRef} tabIndex={-1} className="sr-only">
        {p.project.name}
      </h1>
      <TopBar
        name={p.project.name}
        save={p.save}
        onRename={p.rename}
        onRetry={p.retry}
        onFlush={p.flush}
      />
      {!desktop && (
        <div role="group" aria-label="Panes" className="flex border-b border-edge bg-panel">
          {PANES.map(({ id: paneId, label }) => (
            <button
              key={paneId}
              type="button"
              aria-pressed={pane === paneId}
              onClick={() => setPane(paneId)}
              className={`min-h-11 flex-1 border-b-2 text-sm focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-focus ${
                pane === paneId ? 'border-accent bg-wash font-semibold text-strong' : 'border-transparent font-medium text-muted'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      )}
      <div className={`grid min-h-0 flex-1 grid-cols-1 grid-rows-[minmax(0,1fr)] ${columns}`}>
        <div data-pane="files" hidden={hide('files')} className="min-h-0 overflow-hidden">
          <FileList
            files={files}
            activeId={p.activeId}
            expanded={desktop ? filesExpanded : true}
            onToggle={desktop ? () => setFilesExpanded((v) => !v) : undefined}
            onOpen={(fileId) => {
              p.open(fileId)
              // On a wide screen every pane stays shown, so nothing hides under the focus.
              if (!desktop) focusPanelRef.current = true
              setPane('code')
            }}
            onAdd={p.addFile}
            onRename={p.renameFile}
            onRemove={p.removeFile}
          />
        </div>
        <div data-pane="code" hidden={hide('code')} className="flex min-h-0 flex-col overflow-hidden">
          <EditorTabs files={openFiles} activeId={p.activeId} onSelect={p.open} onClose={p.close} />
          <div
            id={PANEL_ID}
            role={openFiles.length === 0 ? undefined : 'tabpanel'}
            tabIndex={-1}
            aria-labelledby={p.activeId === null || openFiles.length === 0 ? undefined : tabDomId(p.activeId)}
            className="min-h-0 flex-1 overflow-hidden focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-focus"
          >
            {openFiles.length === 0 ? (
              <p className="p-4 text-sm text-muted">
                {files.length === 0
                  ? 'This project has no files. Add one to start.'
                  : 'No file is open. Choose one from the list.'}
              </p>
            ) : (
              <CodePane files={openFiles} activeId={p.activeId} onEdit={p.edit} />
            )}
          </div>
        </div>
        <div data-testid="preview-slot" hidden={hide('preview')} className="flex min-h-0 flex-col overflow-hidden border-edge bg-panel md:border-l">
          {indexError !== null && !hasIndex && (
            <p role="alert" className="border-b border-edge px-3 py-2 text-sm text-danger">
              {indexError}
            </p>
          )}
          <div className="min-h-0 flex-1">
            <PreviewPane
              key={p.project.id}
              files={files}
              onCreateIndex={() => {
                setIndexError(null)
                return p.addFile('index.html').then(
                  (refusal) => {
                    setIndexError(refusal)
                    return refusal
                  },
                  () => {
                    const sentence = 'Something went wrong. Try again.'
                    setIndexError(sentence)
                    return sentence
                  },
                )
              }}
              beforeRefresh={p.flush}
            />
          </div>
        </div>
      </div>
    </main>
  )
}

export default function WorkspacePage() {
  const { id } = useParams()
  if (!id || !/^[1-9]\d*$/.test(id)) return <Notice>This project does not exist.</Notice>
  return <Workspace id={Number(id)} />
}

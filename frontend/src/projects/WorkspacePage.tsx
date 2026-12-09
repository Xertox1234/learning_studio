import { useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import CodePane from './CodePane'
import EditorTabs, { PANEL_ID, tabDomId } from './EditorTabs'
import FileList from './FileList'
import TopBar from './TopBar'
import { useProject } from './useProject'

function Notice({ children }: { children: string }) {
  return (
    <div className="flex h-dvh flex-col items-center justify-center gap-3 bg-canvas p-6 text-default">
      <p>{children}</p>
      <Link to="/projects" className="text-strong underline focus-visible:outline-2 focus-visible:outline-focus">
        My projects
      </Link>
    </div>
  )
}

function Workspace({ id }: { id: number }) {
  const p = useProject(id)
  const [filesExpanded, setFilesExpanded] = useState(true)

  if (p.status === 'loading') {
    return (
      <p role="status" className="flex h-dvh items-center justify-center bg-canvas text-muted">
        Loading your project…
      </p>
    )
  }
  if (p.status === 'missing') return <Notice>This project does not exist.</Notice>
  if (p.status === 'error' || !p.project) return <Notice>This project could not be loaded. Reload the page to try again.</Notice>

  const files = p.project.files
  const openFiles = p.openIds.flatMap((fileId) => files.find((f) => f.id === fileId) ?? [])
  const columns = filesExpanded ? 'md:grid-cols-[240px_1fr_40%]' : 'md:grid-cols-[3.5rem_1fr_40%]'

  return (
    <div className="flex h-dvh flex-col overflow-hidden bg-canvas">
      <TopBar
        name={p.project.name}
        save={p.save}
        onRename={p.rename}
        onRetry={p.retry}
        onFlush={p.flush}
      />
      <div className={`grid min-h-0 flex-1 grid-cols-1 grid-rows-[auto_minmax(0,1fr)_minmax(0,1fr)] md:grid-rows-1 ${columns}`}>
        <div className="min-h-0 overflow-hidden">
          <FileList
            files={files}
            activeId={p.activeId}
            expanded={filesExpanded}
            onToggle={() => setFilesExpanded((v) => !v)}
            onOpen={p.open}
            onAdd={p.addFile}
            onRename={p.renameFile}
            onRemove={p.removeFile}
          />
        </div>
        <div className="flex min-h-0 flex-col overflow-hidden">
          <EditorTabs files={openFiles} activeId={p.activeId} onSelect={p.open} onClose={p.close} />
          <div
            id={PANEL_ID}
            role="tabpanel"
            tabIndex={-1}
            aria-labelledby={p.activeId === null ? undefined : tabDomId(p.activeId)}
            className="min-h-0 flex-1 overflow-hidden focus:outline-none"
          >
            {openFiles.length === 0 ? (
              <p className="p-4 text-sm text-muted">No file is open. Choose one from the list.</p>
            ) : (
              <CodePane files={openFiles} activeId={p.activeId} onEdit={p.edit} />
            )}
          </div>
        </div>
        <div data-testid="preview-slot" className="min-h-0 overflow-auto border-edge bg-panel md:border-l" />
      </div>
    </div>
  )
}

export default function WorkspacePage() {
  const { id } = useParams()
  if (!id || !/^[1-9]\d*$/.test(id)) return <Notice>This project does not exist.</Notice>
  return <Workspace id={Number(id)} />
}

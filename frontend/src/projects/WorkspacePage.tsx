import { useEffect, useRef, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { useAuth } from '../contexts/AuthContext'
import ChatPanel from './ChatPanel'
import CodePane from './CodePane'
import EditorTabs, { EXTRA_TAB_ID, PANEL_ID, tabDomId } from './EditorTabs'
import FileList from './FileList'
import PreviewPane from './PreviewPane'
import ReviewPane from './ReviewPane'
import TopBar from './TopBar'
import { findByName, suggestionState } from './applySuggestion'
import type { SuggestedFile } from './types'
import { useIsDesktop } from './useIsDesktop'
import { useProject } from './useProject'
import { useProjectChat } from './useProjectChat'
import { useSuggestionApply } from './useSuggestionApply'

type Pane = 'files' | 'code' | 'preview' | 'ai'
const PANES: { id: Pane; label: string }[] = [
  { id: 'files', label: 'Files' },
  { id: 'code', label: 'Code' },
  { id: 'preview', label: 'Preview' },
  { id: 'ai', label: 'AI' },
]

type Review = { messageId: number; file: SuggestedFile }

const AI_PANE_ID = 'ai-pane'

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
  const { user } = useAuth() as { user?: { can_use_ai?: boolean } | null }
  const canUseAi = user?.can_use_ai !== false
  const chat = useProjectChat(id, p.settle)

  // A suggested file under review: not a project file, so never saved or sent to the preview.
  // `reviewShown` is false while a file tab is chosen; the review's tab stays until it is closed.
  const [review, setReview] = useState<Review | null>(null)
  const [reviewShown, setReviewShown] = useState(false)
  const [reviewFor, setReviewFor] = useState(id)
  if (reviewFor !== id) {
    setReviewFor(id)
    setReview(null)
  }
  // Every way of opening a file shows that file, the Apply of a card included.
  const openFile = (fileId: number) => {
    setReviewShown(false)
    p.open(fileId)
  }
  const suggestions = useSuggestionApply({
    files: p.project?.files ?? [],
    edit: p.edit,
    open: openFile,
    addFile: async (name, content) => {
      const refusal = await p.addFile(name, content)
      if (refusal === null) setReviewShown(false)
      return refusal
    },
  })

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

  // A refused Apply in the review sends a phone to the AI pane: focus follows to the card's pane.
  const focusAiRef = useRef(false)
  useEffect(() => {
    if (focusAiRef.current && pane === 'ai') {
      focusAiRef.current = false
      document.getElementById(AI_PANE_ID)?.focus()
    }
  }, [pane])

  // Review on a card moves focus to the review's tab, once that tab is shown (on a phone, in the Code pane).
  const focusReviewRef = useRef(false)
  useEffect(() => {
    if (!focusReviewRef.current || review === null || (!desktop && pane !== 'code')) return
    focusReviewRef.current = false
    document.getElementById(EXTRA_TAB_ID)?.focus()
  }, [review, desktop, pane])

  // The review's own Close and Apply buttons go with it: focus goes to the file tab now shown, or the panel.
  const focusTabRef = useRef(false)
  // The review on screen now, for an Apply that finishes after another Review was pressed.
  const reviewRef = useRef<Review | null>(null)
  useEffect(() => {
    reviewRef.current = review
  }, [review])
  const activeId = p.activeId
  useEffect(() => {
    if (!focusTabRef.current || review !== null) return
    focusTabRef.current = false
    const tab = activeId === null ? null : document.getElementById(tabDomId(activeId))
    ;(tab ?? document.getElementById(PANEL_ID))?.focus()
  }, [review, activeId])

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
  const columns = filesExpanded ? 'md:grid-cols-[320px_minmax(0,1fr)_40%]' : 'md:grid-cols-[3.5rem_minmax(0,1fr)_40%]'
  // With no file tab to show, the review is shown even after a file tab was chosen and closed.
  const reviewActive = review !== null && (reviewShown || openFiles.length === 0)
  const hasPanel = openFiles.length > 0 || review !== null
  const labelledBy = reviewActive ? EXTRA_TAB_ID : p.activeId === null || openFiles.length === 0 ? undefined : tabDomId(p.activeId)

  function showReview(messageId: number, file: SuggestedFile) {
    setReview({ messageId, file })
    setReviewShown(true)
    focusReviewRef.current = true
    if (!desktop) setPane('code')
  }

  function closeReview() {
    setReview(null)
    setReviewShown(false)
  }

  async function applyReview(shown: Review) {
    const applied = await suggestions.apply(shown.messageId, shown.file)
    if (applied) {
      // A Review pressed on another card meanwhile stays, and keeps the focus.
      if (reviewRef.current === shown) focusTabRef.current = true
      setReview((now) => (now === shown ? null : now))
    } else if (!desktop) {
      // The card in the AI pane says why.
      focusAiRef.current = true
      setPane('ai')
    }
  }

  // Adding a file opens it, so the review steps aside for it (its tab stays).
  const addAndShow = async (name: string): Promise<string | null> => {
    const refusal = await p.addFile(name)
    if (refusal === null) setReviewShown(false)
    return refusal
  }

  const chatPanel = (
    <ChatPanel chat={chat} files={files} suggestions={suggestions} canUseAi={canUseAi} onReview={showReview} />
  )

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
        {/* One place in the tree for the chat, so it is never mounted twice and a breakpoint change
            keeps its draft: a column under the file list on a wide screen, its own pane on a phone. */}
        <div
          data-testid="files-column"
          className={desktop ? 'flex min-h-0 flex-col overflow-hidden' : 'contents'}
        >
          <div data-pane="files" hidden={hide('files')} className="min-h-0 flex-1 overflow-hidden">
            <FileList
              files={files}
              activeId={p.activeId}
              expanded={desktop ? filesExpanded : true}
              onToggle={desktop ? () => setFilesExpanded((v) => !v) : undefined}
              onOpen={(fileId) => {
                openFile(fileId)
                // On a wide screen every pane stays shown, so nothing hides under the focus.
                if (!desktop) focusPanelRef.current = true
                setPane('code')
              }}
              onAdd={addAndShow}
              onRename={p.renameFile}
              onRemove={p.removeFile}
            />
          </div>
          <div
            id={AI_PANE_ID}
            data-pane="ai"
            tabIndex={-1}
            hidden={desktop ? !filesExpanded : pane !== 'ai'}
            className="min-h-0 flex-1 overflow-hidden border-edge focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-focus md:border-t md:border-r"
          >
            {chatPanel}
          </div>
        </div>
        <div data-pane="code" hidden={hide('code')} className="flex min-h-0 flex-col overflow-hidden">
          <EditorTabs
            files={openFiles}
            activeId={p.activeId}
            onSelect={openFile}
            onClose={p.close}
            extraTab={
              review === null
                ? undefined
                : {
                    label: `Suggested: ${review.file.name}`,
                    active: reviewActive,
                    onSelect: () => setReviewShown(true),
                    onClose: closeReview,
                  }
            }
          />
          <div
            id={PANEL_ID}
            role={hasPanel ? 'tabpanel' : undefined}
            tabIndex={-1}
            aria-labelledby={labelledBy}
            className="min-h-0 flex-1 overflow-hidden focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-focus"
          >
            {!hasPanel && (
              <p className="p-4 text-sm text-muted">
                {files.length === 0
                  ? 'This project has no files. Add one to start.'
                  : 'No file is open. Choose one from the list.'}
              </p>
            )}
            {openFiles.length > 0 && (
              // Kept mounted under the review so the editors keep their undo history and scroll.
              <div hidden={reviewActive} className="h-full">
                <CodePane files={openFiles} activeId={p.activeId} onEdit={p.edit} />
              </div>
            )}
            {review !== null && reviewActive && (
              <ReviewPane
                key={`${review.messageId}:${review.file.name}`}
                current={findByName(files, review.file.name)?.content ?? null}
                name={review.file.name}
                suggested={review.file.content}
                same={suggestionState(files, review.file) === 'same'}
                onApply={() => void applyReview(review)}
                onClose={() => {
                  focusTabRef.current = true
                  closeReview()
                }}
              />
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
                    if (refusal === null) setReviewShown(false)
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

import { useEffect, useRef } from 'react'
import type { KeyboardEvent } from 'react'
import type { ProjectFile } from './types'

/* eslint-disable react-refresh/only-export-components -- ids shared with the page's tabpanel */
export const PANEL_ID = 'editor-panel'
export const tabDomId = (fileId: number) => `editor-tab-${fileId}`
export const EXTRA_TAB_ID = 'editor-tab-extra'
/* eslint-enable react-refresh/only-export-components */

type Props = {
  files: ProjectFile[]
  activeId: number | null
  onSelect: (fileId: number) => void
  onClose: (fileId: number) => void
  /** One more tab after the files, such as a suggestion under review; it is not a file. */
  extraTab?: { label: string; active: boolean; onSelect(): void; onClose(): void }
}

const CLOSE_HELP_ID = 'editor-tabs-close-help'
const CLOSE_HELP = 'Press Delete to close this tab'

export default function EditorTabs({ files, activeId, onSelect, onClose, extraTab }: Props) {
  const focusActive = useRef(false)
  const hasExtra = extraTab !== undefined
  const extraActive = extraTab?.active ?? false

  // After a tab closes its button is gone: focus goes to the tab that took over, or the panel.
  useEffect(() => {
    if (!focusActive.current) return
    focusActive.current = false
    const id = extraActive ? EXTRA_TAB_ID : activeId === null ? null : tabDomId(activeId)
    const target = id === null ? null : document.getElementById(id)
    ;(target ?? document.getElementById(PANEL_ID))?.focus()
  }, [activeId, files.length, hasExtra, extraActive])

  function closeTab(fileId: number) {
    focusActive.current = true
    onClose(fileId)
  }

  function closeExtra() {
    focusActive.current = true
    extraTab?.onClose()
  }

  // `index` runs over the files, then the extra tab.
  function onKeyDown(event: KeyboardEvent, index: number) {
    if (event.altKey || event.metaKey || event.ctrlKey || event.shiftKey) return
    // On a Mac the key labelled delete sends Backspace.
    if (event.key === 'Delete' || event.key === 'Backspace') {
      event.preventDefault()
      if (index < files.length) closeTab(files[index].id)
      else closeExtra()
      return
    }
    const count = files.length + (extraTab ? 1 : 0)
    let next: number
    if (event.key === 'ArrowRight') next = (index + 1) % count
    else if (event.key === 'ArrowLeft') next = (index - 1 + count) % count
    else if (event.key === 'Home') next = 0
    else if (event.key === 'End') next = count - 1
    else return
    event.preventDefault()
    if (next < files.length) {
      const target = files[next]
      onSelect(target.id)
      document.getElementById(tabDomId(target.id))?.focus()
    } else {
      extraTab?.onSelect()
      document.getElementById(EXTRA_TAB_ID)?.focus()
    }
  }

  if (files.length === 0 && !extraTab) return null
  const active = extraActive ? undefined : files.find((f) => f.id === activeId)

  return (
    <div className="flex shrink-0 items-stretch border-b border-edge bg-panel">
      <span id={CLOSE_HELP_ID} className="sr-only">
        {CLOSE_HELP}
      </span>
    <div role="tablist" aria-label="Open files" className="flex min-w-0 flex-1 overflow-x-auto">
      {files.map((file, index) => {
        const active = file.id === activeId && !extraActive
        return (
          <div
            key={file.id}
            role="presentation"
            className={`flex shrink-0 items-center border-r border-edge ${active ? 'bg-canvas' : 'bg-panel'}`}
          >
            <button
              type="button"
              role="tab"
              id={tabDomId(file.id)}
              aria-selected={active}
              aria-controls={PANEL_ID}
              aria-keyshortcuts="Delete Backspace"
              aria-describedby={CLOSE_HELP_ID}
              title={CLOSE_HELP}
              tabIndex={active ? 0 : -1}
              onClick={() => onSelect(file.id)}
              onKeyDown={(e) => onKeyDown(e, index)}
              className={`px-3 py-2 text-sm focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-focus ${
                active ? 'font-semibold text-strong' : 'text-muted hover:text-strong'
              }`}
            >
              {file.name}
            </button>
            <button
              type="button"
              aria-label={`Close ${file.name}`}
              aria-hidden="true"
              tabIndex={-1}
              onClick={() => closeTab(file.id)}
              className="min-h-11 px-3 py-2 text-sm text-muted hover:text-strong focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-focus md:min-h-0 md:px-2"
            >
              <span aria-hidden="true">×</span>
            </button>
          </div>
        )
      })}
      {extraTab && (
        <div
          role="presentation"
          className={`flex shrink-0 items-center border-r border-edge ${extraActive ? 'bg-canvas' : 'bg-panel'}`}
        >
          <button
            type="button"
            role="tab"
            id={EXTRA_TAB_ID}
            aria-selected={extraActive}
            aria-controls={PANEL_ID}
            aria-keyshortcuts="Delete Backspace"
            aria-describedby={CLOSE_HELP_ID}
            title={CLOSE_HELP}
            tabIndex={extraActive ? 0 : -1}
            onClick={() => extraTab.onSelect()}
            onKeyDown={(e) => onKeyDown(e, files.length)}
            className={`px-3 py-2 text-sm italic focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-focus ${
              extraActive ? 'font-semibold text-strong' : 'text-muted hover:text-strong'
            }`}
          >
            {extraTab.label}
          </button>
          <button
            type="button"
            aria-label={`Close ${extraTab.label}`}
            aria-hidden="true"
            tabIndex={-1}
            onClick={closeExtra}
            className="min-h-11 px-3 py-2 text-sm text-muted hover:text-strong focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-focus md:min-h-0 md:px-2"
          >
            <span aria-hidden="true">×</span>
          </button>
        </div>
      )}
    </div>
      {extraTab && extraActive && (
        <button
          type="button"
          aria-label={`Close ${extraTab.label}`}
          onClick={closeExtra}
          className="min-h-11 shrink-0 border-l border-edge px-3 text-sm text-muted hover:bg-wash hover:text-strong focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-focus md:min-h-0"
        >
          Close
        </button>
      )}
      {active && (
        // One real button for touch, voice and switch users; the marks on each tab stay hidden.
        <button
          type="button"
          aria-label={`Close ${active.name}`}
          onClick={() => closeTab(active.id)}
          className="min-h-11 shrink-0 border-l border-edge px-3 text-sm text-muted hover:bg-wash hover:text-strong focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-focus md:min-h-0"
        >
          Close
        </button>
      )}
    </div>
  )
}

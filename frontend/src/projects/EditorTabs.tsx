import { useEffect, useRef } from 'react'
import type { KeyboardEvent } from 'react'
import type { ProjectFile } from './types'

/* eslint-disable react-refresh/only-export-components -- ids shared with the page's tabpanel */
export const PANEL_ID = 'editor-panel'
export const tabDomId = (fileId: number) => `editor-tab-${fileId}`
/* eslint-enable react-refresh/only-export-components */

type Props = {
  files: ProjectFile[]
  activeId: number | null
  onSelect: (fileId: number) => void
  onClose: (fileId: number) => void
}

export default function EditorTabs({ files, activeId, onSelect, onClose }: Props) {
  const focusActive = useRef(false)

  // After a tab closes its button is gone: focus goes to the tab that took over, or the panel.
  useEffect(() => {
    if (!focusActive.current) return
    focusActive.current = false
    const target = activeId === null ? null : document.getElementById(tabDomId(activeId))
    ;(target ?? document.getElementById(PANEL_ID))?.focus()
  }, [activeId, files.length])

  function onKeyDown(event: KeyboardEvent, index: number) {
    let next: number
    if (event.key === 'ArrowRight') next = (index + 1) % files.length
    else if (event.key === 'ArrowLeft') next = (index - 1 + files.length) % files.length
    else if (event.key === 'Home') next = 0
    else if (event.key === 'End') next = files.length - 1
    else return
    event.preventDefault()
    const target = files[next]
    onSelect(target.id)
    document.getElementById(tabDomId(target.id))?.focus()
  }

  return (
    <div role="tablist" aria-label="Open files" className="flex overflow-x-auto border-b border-edge bg-panel">
      {files.map((file, index) => {
        const active = file.id === activeId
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
              onClick={() => {
                focusActive.current = true
                onClose(file.id)
              }}
              className="px-2 py-2 text-sm text-muted hover:text-strong focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-focus"
            >
              <span aria-hidden="true">×</span>
            </button>
          </div>
        )
      })}
    </div>
  )
}

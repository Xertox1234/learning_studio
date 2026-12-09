import { useEffect, useRef } from 'react'
import type { ConsoleEntry } from './types'

// Message text is the learner's own output: it is only ever rendered as a text node.
export default function ConsoleStrip({ entries, onClear }: { entries: ConsoleEntry[]; onClear: () => void }) {
  const logRef = useRef<HTMLDivElement>(null)
  // Follow new lines only while the learner is at the bottom; scrolling up leaves the view alone.
  const stick = useRef(true)
  useEffect(() => {
    const el = logRef.current
    if (el && stick.current) el.scrollTop = el.scrollHeight
  }, [entries])

  return (
    <section aria-label="Console" className="flex h-40 shrink-0 flex-col border-t border-edge bg-panel">
      <div className="flex items-center justify-between px-3 py-1">
        <h2 className="text-sm font-semibold text-strong">Console</h2>
        <button
          type="button"
          onClick={onClear}
          className="min-h-11 rounded px-3 text-sm text-muted hover:bg-wash hover:text-strong focus-visible:outline-2 focus-visible:outline-focus md:min-h-0 md:px-2 md:py-1"
        >
          Clear
        </button>
      </div>
      <div
        ref={logRef}
        onScroll={(e) => {
          const el = e.currentTarget
          stick.current = el.scrollHeight - el.scrollTop - el.clientHeight <= 8
        }}
        role="log" aria-label="Console output"
        className="min-h-0 flex-1 overflow-auto px-3 pb-2 font-mono text-xs"
      >
        {entries.length === 0 ? (
          <p className="text-muted">Nothing logged yet.</p>
        ) : (
          entries.map((e) => (
            <div key={e.id} data-testid="console-entry" className="flex gap-2 border-b border-edge py-0.5">
              <span className={`shrink-0 font-semibold ${e.level === 'error' ? 'text-danger' : 'text-muted'}`}>{e.level}</span>
              <span className="min-w-0 flex-1 whitespace-pre-wrap break-words text-default">{e.text}</span>
              {e.file !== undefined && (
                <span className="shrink-0 text-muted">
                  {e.file}
                  {e.line !== undefined ? `:${e.line}` : ''}
                </span>
              )}
            </div>
          ))
        )}
      </div>
    </section>
  )
}

import { useEffect, useRef, useState } from 'react'
import type { ConsoleEntry } from './types'

const SUMMARY_DELAY_MS = 1000

function summarise(entries: ConsoleEntry[]): string {
  if (entries.length === 0) return ''
  const errors = entries.filter((e) => e.level === 'error').length
  const messages = `${entries.length} console message${entries.length === 1 ? '' : 's'}`
  return errors === 0 ? messages : `${messages}, ${errors} error${errors === 1 ? '' : 's'}`
}

// Message text is the learner's own output: it is only ever rendered as a text node.
export default function ConsoleStrip({ entries, onClear }: { entries: ConsoleEntry[]; onClear: () => void }) {
  const logRef = useRef<HTMLDivElement>(null)
  // Follow new lines only while the learner is at the bottom; scrolling up leaves the view alone.
  const stick = useRef(true)
  // The log itself is silent (a noisy page would drown a screen reader); a short count is announced
  // once the page has been quiet for a moment.
  const [summary, setSummary] = useState('')
  useEffect(() => {
    const el = logRef.current
    if (entries.length === 0) stick.current = true
    if (el && stick.current) el.scrollTop = el.scrollHeight
    const timer = setTimeout(() => setSummary(summarise(entries)), SUMMARY_DELAY_MS)
    return () => clearTimeout(timer)
  }, [entries])

  return (
    <section aria-label="Console" className="flex h-40 max-h-[30dvh] shrink-0 flex-col border-t border-edge bg-panel">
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
      <p role="status" className="sr-only">
        {summary}
      </p>
      {entries.length === 0 && <p className="px-3 font-mono text-xs text-muted">Nothing logged yet.</p>}
      <div
        ref={logRef}
        onScroll={(e) => {
          const el = e.currentTarget
          stick.current = el.scrollHeight - el.scrollTop - el.clientHeight <= 8
        }}
        role="log"
        aria-label="Console output"
        aria-live="off"
        tabIndex={0}
        className="min-h-0 flex-1 overflow-auto px-3 pb-2 font-mono text-xs focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-focus"
      >
        {entries.map((e) => (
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
        ))}
      </div>
    </section>
  )
}

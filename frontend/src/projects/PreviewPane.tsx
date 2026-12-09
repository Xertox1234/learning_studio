import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { buildPreview } from './buildPreview'
import ConsoleStrip from './ConsoleStrip'
import type { ConsoleEntry, ProjectFile } from './types'
import { CONSOLE_MAX_ENTRIES, REFRESH_DELAY_MS, usePreviewMessages } from './usePreviewMessages'

const DEFAULT_ENTRY = 'index.html'

type Built = { html: string } | { missing: string }

export default function PreviewPane({
  files,
  onCreateIndex,
  beforeRefresh,
}: {
  files: ProjectFile[]
  onCreateIndex(): void
  beforeRefresh(): Promise<void>
}) {
  const [built, setBuilt] = useState<Built>(() => buildPreview(files, DEFAULT_ENTRY))
  // The generation is the iframe's key: a new number is a new, empty frame.
  const [generation, setGeneration] = useState(0)
  const [entries, setEntries] = useState<ConsoleEntry[]>([])
  const [auto, setAuto] = useState(true)

  const frame = useRef<HTMLIFrameElement>(null)
  const filesRef = useRef(files)
  const entryRef = useRef(DEFAULT_ENTRY)
  const beforeRefreshRef = useRef(beforeRefresh)
  const htmlRef = useRef<string | null>('html' in built ? built.html : null)
  const answeredRef = useRef(false)
  const requestRef = useRef(0)
  const mountedRef = useRef(true)
  const nextId = useRef(0)
  useEffect(() => {
    filesRef.current = files
    beforeRefreshRef.current = beforeRefresh
  })
  useEffect(() => {
    mountedRef.current = true
    return () => {
      mountedRef.current = false
    }
  }, [])

  const refresh = useCallback(async () => {
    const request = ++requestRef.current
    try {
      await beforeRefreshRef.current()
    } catch {
      // The refresh goes ahead; a failed save shows in the top bar.
    }
    if (!mountedRef.current || request !== requestRef.current) return
    if (!filesRef.current.some((f) => f.name === entryRef.current)) entryRef.current = DEFAULT_ENTRY
    const result = buildPreview(filesRef.current, entryRef.current)
    htmlRef.current = 'html' in result ? result.html : null
    answeredRef.current = false
    setBuilt(result)
    setEntries([])
    setGeneration((g) => g + 1)
  }, [])

  usePreviewMessages(frame, {
    onReady() {
      // A page that posts "ready" itself must not make the shell reload it over and over.
      if (answeredRef.current || htmlRef.current === null) return
      answeredRef.current = true
      frame.current?.contentWindow?.postMessage({ type: 'render', html: htmlRef.current }, '*')
    },
    onConsole(entry) {
      setEntries((prev) => [...prev, { ...entry, id: ++nextId.current }].slice(-CONSOLE_MAX_ENTRIES))
    },
    onNavigate(file) {
      const target = filesRef.current.find((f) => f.name === file)
      if (!target || !target.name.toLowerCase().endsWith('.html')) return
      entryRef.current = target.name
      void refresh()
    },
  })

  // Compared by content, so re-rendering with equal files schedules nothing.
  const signature = useMemo(() => JSON.stringify(files.map((f) => [f.id, f.name, f.content])), [files])
  const firstSignature = useRef(signature)
  const missing = 'missing' in built
  useEffect(() => {
    if (signature === firstSignature.current) return
    firstSignature.current = signature
    if (!auto && !missing) return
    const timer = setTimeout(() => void refresh(), REFRESH_DELAY_MS)
    return () => clearTimeout(timer)
  }, [signature, auto, missing, refresh])

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-edge px-3 py-1">
        <h2 className="text-sm font-semibold text-strong">Preview</h2>
        <div className="flex items-center gap-3">
          <label className="flex min-h-11 items-center gap-2 text-sm text-default md:min-h-0">
            <button
              type="button"
              role="switch"
              aria-checked={auto}
              aria-label="Auto-refresh"
              onClick={() => setAuto((v) => !v)}
              className={`relative h-5 w-9 shrink-0 rounded-full border border-edge transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus ${
                auto ? 'bg-strong' : 'bg-wash'
              }`}
            >
              <span
                aria-hidden="true"
                className={`absolute top-0.5 h-3.5 w-3.5 rounded-full bg-panel transition-all ${auto ? 'left-[1.1rem]' : 'left-0.5'}`}
              />
            </button>
            <span aria-hidden="true">Auto-refresh</span>
          </label>
          <button
            type="button"
            onClick={() => void refresh()}
            className="min-h-11 rounded-lg bg-wash px-3 py-1 text-sm font-medium text-strong transition-colors hover:bg-wash-strong focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus md:min-h-0"
          >
            Refresh preview
          </button>
        </div>
      </div>
      <div className="min-h-0 flex-1 bg-canvas">
        {missing ? (
          <div className="flex h-full flex-col items-center justify-center gap-3 p-4 text-center">
            <p className="text-default">This project has no index.html.</p>
            <button
              type="button"
              onClick={onCreateIndex}
              className="min-h-11 rounded-lg bg-wash px-3 py-2 text-sm font-medium text-strong transition-colors hover:bg-wash-strong focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
            >
              Create index.html
            </button>
          </div>
        ) : (
          <iframe
            key={generation}
            ref={frame}
            title="Preview of your page"
            src="/preview-frame/"
            sandbox="allow-scripts allow-forms"
            className="h-full w-full border-0 bg-panel"
          />
        )}
      </div>
      <ConsoleStrip entries={entries} onClear={() => setEntries([])} />
    </div>
  )
}

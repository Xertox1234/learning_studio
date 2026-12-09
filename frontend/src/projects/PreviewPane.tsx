import { useCallback, useEffect, useRef, useState } from 'react'
import { buildPreview } from './buildPreview'
import ConsoleStrip from './ConsoleStrip'
import type { ConsoleEntry, ProjectFile } from './types'
import { CONSOLE_MAX_ENTRIES, REFRESH_DELAY_MS, usePreviewMessages } from './usePreviewMessages'

const DEFAULT_ENTRY = 'index.html'
const NAVIGATION_LIMIT = 5
const NAVIGATION_WINDOW_MS = 3000
const NAVIGATION_STOPPED = 'The preview stopped following links because the page kept changing page by itself.'

type Built = { html: string } | { missing: string }

function sameFiles(a: ProjectFile[], b: ProjectFile[]): boolean {
  return a.length === b.length && a.every((f, i) => f.id === b[i].id && f.name === b[i].name && f.content === b[i].content)
}

export default function PreviewPane({
  files,
  onCreateIndex,
  beforeRefresh,
}: {
  files: ProjectFile[]
  /** Resolves to the refusal sentence, or null once index.html exists. */
  onCreateIndex(): Promise<string | null>
  beforeRefresh(): Promise<void>
}) {
  const [built, setBuilt] = useState<Built>(() => buildPreview(files, DEFAULT_ENTRY))
  // The generation is the iframe's key: a new number is a new, empty frame.
  const [generation, setGeneration] = useState(0)
  const [entries, setEntries] = useState<ConsoleEntry[]>([])
  const [auto, setAuto] = useState(true)
  const missing = 'missing' in built

  const frame = useRef<HTMLIFrameElement>(null)
  const headingRef = useRef<HTMLHeadingElement>(null)
  const filesRef = useRef(files)
  const renderedRef = useRef(files) // the files the current frame was built from
  const lastSeenRef = useRef(files)
  const entryRef = useRef(DEFAULT_ENTRY)
  const beforeRefreshRef = useRef(beforeRefresh)
  const htmlRef = useRef<string | null>('html' in built ? built.html : null)
  const answeredRef = useRef<Window | null>(null) // the window that already got its page
  const requestRef = useRef(0)
  const mountedRef = useRef(true)
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const enabledRef = useRef(true)
  const navigationsRef = useRef<number[]>([])
  const stoppedRef = useRef(false)
  const focusHeadingRef = useRef(false)
  const focusFrameRef = useRef(false) // the old frame had focus: give it to the new one
  const nextId = useRef(0)
  const bufferRef = useRef<ConsoleEntry[]>([])
  const rafRef = useRef<number | null>(null)

  useEffect(() => {
    filesRef.current = files
    beforeRefreshRef.current = beforeRefresh
    enabledRef.current = auto || missing
  })
  useEffect(() => {
    mountedRef.current = true
    return () => {
      mountedRef.current = false
      if (timerRef.current !== null) clearTimeout(timerRef.current)
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current)
    }
  }, [])

  // Console lines are buffered and shown once per animation frame, so a noisy page costs one render per frame.
  const flushEntries = useCallback(() => {
    rafRef.current = null
    const batch = bufferRef.current
    bufferRef.current = []
    if (mountedRef.current && batch.length > 0) setEntries((prev) => [...prev, ...batch].slice(-CONSOLE_MAX_ENTRIES))
  }, [])
  const pushEntry = useCallback(
    (entry: Omit<ConsoleEntry, 'id'>) => {
      const buffer = bufferRef.current
      buffer.push({ ...entry, id: ++nextId.current })
      if (buffer.length > CONSOLE_MAX_ENTRIES) buffer.splice(0, buffer.length - CONSOLE_MAX_ENTRIES)
      if (rafRef.current === null) rafRef.current = requestAnimationFrame(flushEntries)
    },
    [flushEntries],
  )
  const clearConsole = useCallback(() => {
    bufferRef.current = []
    if (rafRef.current !== null) cancelAnimationFrame(rafRef.current)
    rafRef.current = null
    setEntries([])
  }, [])

  const resetNavigations = useCallback(() => {
    navigationsRef.current = []
    stoppedRef.current = false
  }, [])

  const refresh = useCallback(async () => {
    if (timerRef.current !== null) clearTimeout(timerRef.current)
    timerRef.current = null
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
    renderedRef.current = filesRef.current
    setBuilt(result)
    clearConsole()
    // Still stopped: the notice must outlive the console being emptied for the new frame.
    if (stoppedRef.current) pushEntry({ level: 'warn', text: NAVIGATION_STOPPED })
    focusFrameRef.current = frame.current !== null && document.activeElement === frame.current
    setGeneration((g) => g + 1)
  }, [clearConsole, pushEntry])

  const schedule = useCallback(() => {
    if (timerRef.current !== null) clearTimeout(timerRef.current)
    timerRef.current = setTimeout(() => void refresh(), REFRESH_DELAY_MS)
  }, [refresh])

  usePreviewMessages(frame, {
    onReady() {
      // Each window gets its page once: a page that posts "ready" itself cannot make the shell reload it
      // over and over, and a late "ready" from an old frame cannot use up the new frame's answer.
      const win = frame.current?.contentWindow
      if (!win || htmlRef.current === null || answeredRef.current === win) return
      answeredRef.current = win
      win.postMessage({ type: 'render', html: htmlRef.current }, '*')
    },
    onConsole: pushEntry,
    onNavigate(file) {
      if (stoppedRef.current) return
      const target = filesRef.current.find((f) => f.name === file)
      if (!target || !target.name.toLowerCase().endsWith('.html')) return
      const now = Date.now()
      const recent = navigationsRef.current.filter((t) => now - t < NAVIGATION_WINDOW_MS)
      if (recent.length >= NAVIGATION_LIMIT) {
        stoppedRef.current = true
        pushEntry({ level: 'warn', text: NAVIGATION_STOPPED })
        return
      }
      navigationsRef.current = [...recent, now]
      entryRef.current = target.name
      void refresh()
    },
  })

  // A change to any file's name or content, or to the file list, starts the countdown again.
  // Compared by content, so a re-render with equal files does nothing.
  useEffect(() => {
    if (sameFiles(files, lastSeenRef.current)) return
    lastSeenRef.current = files
    resetNavigations()
    if (enabledRef.current) schedule()
  }, [files, schedule, resetNavigations])

  // Turning Auto-refresh on shows what was edited while it was off; turning it off cancels the countdown.
  useEffect(() => {
    if (!(auto || missing)) {
      if (timerRef.current !== null) clearTimeout(timerRef.current)
      timerRef.current = null
      return
    }
    if (!sameFiles(filesRef.current, renderedRef.current)) schedule()
  }, [auto, missing, schedule])

  useEffect(() => {
    if (focusFrameRef.current) {
      focusFrameRef.current = false
      frame.current?.focus()
    }
  }, [generation])

  useEffect(() => {
    if (!missing && focusHeadingRef.current) {
      focusHeadingRef.current = false
      headingRef.current?.focus()
    }
  }, [missing])

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-edge px-3 py-1">
        <h2 ref={headingRef} tabIndex={-1} className="text-sm font-semibold text-strong focus-visible:outline-2 focus-visible:outline-focus">
          Preview
        </h2>
        <div className="flex items-center gap-3">
          <label className="flex min-h-11 items-center gap-2 text-sm text-default md:min-h-0">
            <button
              type="button"
              role="switch"
              aria-checked={auto}
              aria-label="Auto-refresh"
              onClick={() => setAuto((v) => !v)}
              className={`relative h-5 w-9 shrink-0 rounded-full border transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus ${
                auto ? 'border-accent bg-accent' : 'border-edge-strong bg-wash'
              }`}
            >
              <span
                aria-hidden="true"
                className={`absolute top-0.5 h-3.5 w-3.5 rounded-full transition-all motion-reduce:transition-none ${auto ? 'left-[1.1rem] bg-canvas' : 'left-0.5 bg-edge-strong'}`}
              />
            </button>
            <span aria-hidden="true">Auto-refresh</span>
          </label>
          <button
            type="button"
            onClick={() => {
              resetNavigations()
              void refresh()
            }}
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
              onClick={() => {
                focusHeadingRef.current = true
                onCreateIndex().then(
                  (refusal) => {
                    if (refusal !== null) focusHeadingRef.current = false
                  },
                  () => {
                    focusHeadingRef.current = false
                  },
                )
              }}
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
            className="h-full w-full border-0"
            // A web page's own canvas is white whatever the app's theme, so the frame must not show the dark panel.
            style={{ backgroundColor: 'white' }}
          />
        )}
      </div>
      <ConsoleStrip entries={entries} onClear={clearConsole} />
    </div>
  )
}

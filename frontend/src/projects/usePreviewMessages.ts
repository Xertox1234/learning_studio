import { useEffect, useRef, type RefObject } from 'react'
import type { ConsoleEntry, ConsoleLevel } from './types'

export const REFRESH_DELAY_MS = 700
export const CONSOLE_MAX_ENTRIES = 200
export const CONSOLE_MAX_CHARS = 2000
const MAX_NAME_CHARS = 200
const LEVELS: readonly ConsoleLevel[] = ['log', 'info', 'warn', 'error']

export type PreviewHandlers = {
  onReady(): void
  onConsole(entry: Omit<ConsoleEntry, 'id'>): void
  onNavigate(file: string): void
}

type Parsed =
  | { type: 'ready' }
  | { type: 'console'; entry: Omit<ConsoleEntry, 'id'> }
  | { type: 'navigate'; file: string }

// Everything in a message comes from the learner's own code, so nothing is trusted:
// each field is checked here and anything that does not fit is dropped.
function parse(data: unknown): Parsed | null {
  if (typeof data !== 'object' || data === null) return null
  const m = data as Record<string, unknown>
  if (m.type === 'ready') return { type: 'ready' }
  if (m.type === 'navigate') {
    if (typeof m.file !== 'string' || m.file.length === 0 || m.file.length > MAX_NAME_CHARS) return null
    return { type: 'navigate', file: m.file }
  }
  if (m.type === 'console') {
    if (typeof m.level !== 'string' || !(LEVELS as readonly string[]).includes(m.level)) return null
    if (typeof m.text !== 'string') return null
    const entry: Omit<ConsoleEntry, 'id'> = { level: m.level as ConsoleLevel, text: m.text.slice(0, CONSOLE_MAX_CHARS) }
    if (typeof m.file === 'string' && m.file.length <= MAX_NAME_CHARS) entry.file = m.file
    if (typeof m.line === 'number' && Number.isSafeInteger(m.line) && m.line >= 0) entry.line = m.line
    return { type: 'console', entry }
  }
  return null
}

export function usePreviewMessages(frame: RefObject<HTMLIFrameElement | null>, handlers: PreviewHandlers): void {
  const handlersRef = useRef(handlers)
  useEffect(() => {
    handlersRef.current = handlers
  })

  useEffect(() => {
    function onMessage(event: MessageEvent) {
      // The frame has an opaque origin ("null"), so the source window is the only check there is.
      const target = frame.current?.contentWindow
      if (!target || event.source !== target) return
      const message = parse(event.data)
      if (!message) return
      const h = handlersRef.current
      if (message.type === 'ready') h.onReady()
      else if (message.type === 'console') h.onConsole(message.entry)
      else h.onNavigate(message.file)
    }
    window.addEventListener('message', onMessage)
    return () => window.removeEventListener('message', onMessage)
  }, [frame])
}

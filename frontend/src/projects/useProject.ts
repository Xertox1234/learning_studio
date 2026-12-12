import { useCallback, useEffect, useRef, useState } from 'react'
import { createFile, deleteFile, getProject, renameProject, updateFile } from './api'
import type { Project } from './types'

export const SAVE_DELAY_MS = 1000
export const KEEPALIVE_MAX_BYTES = 60_000

export type SaveState = { state: 'saved' | 'saving' | 'failed'; error?: string }
type Status = 'loading' | 'ready' | 'missing' | 'error'
type Tabs = { openIds: number[]; activeId: number | null }

const SAVED: SaveState = { state: 'saved' }
const NO_TABS: Tabs = { openIds: [], activeId: null }

const utf8Size = (text: string) => new TextEncoder().encode(text).length

// The saves of one project that the server has not answered yet. A project change swaps in a new
// ledger; the old project's late answers still finish their own work against it.
type Ledger = {
  counts: Map<number, number> // file -> saves in flight
  resend: Set<number> // files to send once more when their count reaches 0
  lastSent: Map<number, string> // file -> content of its newest save
}
const newLedger = (): Ledger => ({ counts: new Map(), resend: new Set(), lastSent: new Map() })

export function useProject(id: number) {
  const [status, setStatus] = useState<Status>('loading')
  const [project, setProject] = useState<Project | null>(null)
  const [tabs, setTabs] = useState<Tabs>(NO_TABS)
  const [save, setSave] = useState<SaveState>(SAVED)

  // A different project starts from scratch (state reset during render, not in an effect).
  const [loadedId, setLoadedId] = useState(id)
  if (loadedId !== id) {
    setLoadedId(id)
    setStatus('loading')
    setProject(null)
    setTabs(NO_TABS)
    setSave(SAVED)
  }

  const projectRef = useRef<Project | null>(null)
  const saveRef = useRef<SaveState>(SAVED)
  const mounted = useRef(false)
  const timers = useRef(new Map<number, ReturnType<typeof setTimeout>>())
  // Count of edits made to each file; a response only counts if it answers the latest one.
  const revisions = useRef(new Map<number, number>())
  const unsaved = useRef(new Set<number>()) // edited, and no answer yet for the latest edit
  const failed = useRef(new Map<number, string>()) // last save of the file failed: file -> sentence
  const ledgerRef = useRef<Ledger>(newLedger())
  const sendAgain = useRef<(fileId: number) => void>(() => {}) // `send`, for its own answer handler
  const waiters = useRef<Array<(settled: boolean) => void>>([]) // `settle` calls not yet answered

  // Answers the waiting `settle` calls once every save has succeeded, or as soon as one failed.
  const answerWaiters = useCallback(() => {
    if (waiters.current.length === 0) return
    let settled: boolean
    if (failed.current.size > 0) settled = false
    else if (unsaved.current.size === 0 && ledgerRef.current.counts.size === 0) settled = true
    else return
    const waiting = waiters.current
    waiters.current = []
    for (const resolve of waiting) resolve(settled)
  }, [])

  const refresh = useCallback(() => {
    answerWaiters()
    let next: SaveState = SAVED
    if (failed.current.size > 0) {
      next = { state: 'failed', error: failed.current.values().next().value }
    } else if (unsaved.current.size > 0 || ledgerRef.current.counts.size > 0) {
      next = { state: 'saving' }
    }
    if (next.state === saveRef.current.state && next.error === saveRef.current.error) return
    saveRef.current = next
    if (mounted.current) setSave(next)
  }, [answerWaiters])

  const putProject = useCallback((next: Project | null) => {
    projectRef.current = next
    setProject(next)
  }, [])

  // Sends one file's latest content. Does not wait for the answer. A send asked for while a save
  // of the file is in flight is queued and goes out once every save of it is answered, so the
  // server cannot apply two saves of a file out of order. `urgent` (the tab is hidden, or the hook
  // is going away) sends at once regardless; because the two may then arrive in either order, the
  // latest content is sent once more after both are answered. A file is marked saved or failed
  // only by the answer that leaves nothing of it in flight.
  const send = useCallback(
    (fileId: number, options: { keepalive?: boolean; urgent?: boolean } = {}) => {
      const timer = timers.current.get(fileId)
      if (timer !== undefined) clearTimeout(timer)
      timers.current.delete(fileId)
      const current = projectRef.current
      const file = current?.files.find((f) => f.id === fileId)
      if (!current || !file) return
      const ledger = ledgerRef.current
      const overlap = (ledger.counts.get(fileId) ?? 0) > 0
      if (overlap && !options.urgent) {
        ledger.resend.add(fileId)
        return
      }
      if (overlap) ledger.resend.add(fileId)
      else ledger.resend.delete(fileId)
      const content = file.content
      const revision = revisions.current.get(fileId) ?? 0
      const fits = utf8Size(JSON.stringify({ content })) < KEEPALIVE_MAX_BYTES
      const projectId = current.id
      ledger.counts.set(fileId, (ledger.counts.get(fileId) ?? 0) + 1)
      ledger.lastSent.set(fileId, content)
      failed.current.delete(fileId)
      refresh()
      void updateFile(projectId, fileId, { content }, options.keepalive ? { keepalive: fits } : undefined).then(
        (result) => {
          const left = (ledger.counts.get(fileId) ?? 1) - 1
          if (left > 0) ledger.counts.set(fileId, left)
          else ledger.counts.delete(fileId)
          // The project has since been replaced: finish its overlap there, touch nothing here.
          if (ledger !== ledgerRef.current) {
            if (left === 0 && ledger.resend.delete(fileId)) {
              void updateFile(projectId, fileId, { content: ledger.lastSent.get(fileId) ?? content }, undefined)
            }
            return
          }
          if (left > 0) return
          if (!projectRef.current?.files.some((f) => f.id === fileId)) {
            ledger.resend.delete(fileId)
            refresh()
            return
          }
          if (ledger.resend.has(fileId)) {
            sendAgain.current(fileId)
            return
          }
          // Edited while in flight: the pending timer sends the newer text and settles the file.
          if (timers.current.has(fileId)) {
            refresh()
            return
          }
          if ((revisions.current.get(fileId) ?? 0) !== revision) {
            sendAgain.current(fileId)
            return
          }
          if (result.ok) unsaved.current.delete(fileId)
          else failed.current.set(fileId, result.error)
          refresh()
        },
      )
    },
    [refresh],
  )

  useEffect(() => {
    sendAgain.current = (fileId) => send(fileId)
  }, [send])

  const flushNow = useCallback(
    (options?: { keepalive?: boolean; urgent?: boolean }) => {
      for (const fileId of new Set([...timers.current.keys(), ...ledgerRef.current.resend])) send(fileId, options)
    },
    [send],
  )

  useEffect(() => {
    mounted.current = true
    let cancelled = false
    ledgerRef.current = newLedger()
    revisions.current.clear()
    unsaved.current.clear()
    failed.current.clear()
    projectRef.current = null
    saveRef.current = SAVED
    void getProject(id).then((result) => {
      if (cancelled) return
      if (!result.ok) {
        setStatus(result.status === 404 ? 'missing' : 'error')
        return
      }
      const first = result.data.files.find((f) => f.name === 'index.html') ?? result.data.files[0]
      putProject(result.data)
      setTabs(first ? { openIds: [first.id], activeId: first.id } : NO_TABS)
      setStatus('ready')
    })
    const pending = timers.current
    return () => {
      cancelled = true
      // A save that fails after this point cannot be reported to the learner. The page
      // using this hook must wait for `save.state === 'saved'` before navigating away.
      flushNow({ urgent: true })
      for (const timer of pending.values()) clearTimeout(timer)
      pending.clear()
      mounted.current = false
      // Nobody is left to report the outcome: a waiting `settle` gets false rather than hanging.
      const waiting = waiters.current
      waiters.current = []
      for (const resolve of waiting) resolve(false)
    }
  }, [id, flushNow, putProject])

  useEffect(() => {
    const onVisibility = () => {
      if (document.visibilityState === 'hidden') flushNow({ keepalive: true, urgent: true })
    }
    const onBeforeUnload = (event: BeforeUnloadEvent) => {
      if (saveRef.current.state !== 'saved') {
        event.preventDefault()
        event.returnValue = ''
      }
    }
    document.addEventListener('visibilitychange', onVisibility)
    window.addEventListener('beforeunload', onBeforeUnload)
    return () => {
      document.removeEventListener('visibilitychange', onVisibility)
      window.removeEventListener('beforeunload', onBeforeUnload)
    }
  }, [flushNow])

  const open = useCallback((fileId: number) => {
    setTabs((t) => ({ openIds: t.openIds.includes(fileId) ? t.openIds : [...t.openIds, fileId], activeId: fileId }))
  }, [])

  const close = useCallback((fileId: number) => {
    setTabs((t) => {
      const index = t.openIds.indexOf(fileId)
      if (index < 0) return t
      const openIds = t.openIds.filter((x) => x !== fileId)
      if (t.activeId !== fileId) return { openIds, activeId: t.activeId }
      return { openIds, activeId: openIds[index] ?? openIds[index - 1] ?? null }
    })
  }, [])

  const edit = useCallback(
    (fileId: number, content: string) => {
      const current = projectRef.current
      if (!current || !current.files.some((f) => f.id === fileId)) return
      putProject({ ...current, files: current.files.map((f) => (f.id === fileId ? { ...f, content } : f)) })
      revisions.current.set(fileId, (revisions.current.get(fileId) ?? 0) + 1)
      unsaved.current.add(fileId)
      failed.current.delete(fileId)
      const old = timers.current.get(fileId)
      if (old !== undefined) clearTimeout(old)
      timers.current.set(
        fileId,
        setTimeout(() => send(fileId), SAVE_DELAY_MS),
      )
      refresh()
    },
    [putProject, refresh, send],
  )

  const retry = useCallback(() => {
    const ids = new Set([...failed.current.keys(), ...unsaved.current])
    for (const fileId of ids) send(fileId)
  }, [send])

  const flush = useCallback(async () => {
    flushNow()
  }, [flushNow])

  // Sends every pending edit now and waits: true once nothing is unsaved or in flight, false as
  // soon as a save has failed (or one already had). `flush` stays the non-waiting version.
  const settle = useCallback((): Promise<boolean> => {
    if (!mounted.current) return Promise.resolve(false)
    flushNow()
    return new Promise<boolean>((resolve) => {
      waiters.current.push(resolve)
      answerWaiters()
    })
  }, [answerWaiters, flushNow])

  const addFile = useCallback(
    async (name: string, content?: string): Promise<string | null> => {
      const current = projectRef.current
      if (!current) return 'Something went wrong. Try again.'
      const result = await createFile(current.id, name, content)
      if (!result.ok) return result.error
      if (projectRef.current?.id !== current.id) return null
      const latest = projectRef.current
      putProject({ ...latest, files: [...latest.files, result.data] })
      open(result.data.id)
      return null
    },
    [open, putProject],
  )

  const renameFile = useCallback(
    async (fileId: number, name: string) => {
      const current = projectRef.current
      if (!current) return 'Something went wrong. Try again.'
      const result = await updateFile(current.id, fileId, { name })
      if (!result.ok) return result.error
      if (projectRef.current?.id !== current.id) return null
      const latest = projectRef.current
      // Keep the local content: the answer may predate an edit made while it was on its way.
      putProject({
        ...latest,
        files: latest.files.map((f) =>
          f.id === fileId ? { ...f, name: result.data.name, updated_at: result.data.updated_at } : f,
        ),
      })
      return null
    },
    [putProject],
  )

  const removeFile = useCallback(
    async (fileId: number) => {
      const current = projectRef.current
      if (!current) return 'Something went wrong. Try again.'
      const hadPending = timers.current.has(fileId)
      const timer = timers.current.get(fileId)
      if (timer !== undefined) clearTimeout(timer)
      timers.current.delete(fileId)
      const result = await deleteFile(current.id, fileId)
      if (!result.ok) {
        if (hadPending && !timers.current.has(fileId)) {
          timers.current.set(
            fileId,
            setTimeout(() => send(fileId), SAVE_DELAY_MS),
          )
        }
        return result.error
      }
      if (projectRef.current?.id !== current.id) return null
      const stale = timers.current.get(fileId)
      if (stale !== undefined) clearTimeout(stale)
      timers.current.delete(fileId)
      revisions.current.delete(fileId)
      ledgerRef.current.resend.delete(fileId)
      unsaved.current.delete(fileId)
      failed.current.delete(fileId)
      const latest = projectRef.current
      putProject({ ...latest, files: latest.files.filter((f) => f.id !== fileId) })
      close(fileId)
      refresh()
      return null
    },
    [close, putProject, refresh, send],
  )

  const rename = useCallback(
    async (name: string) => {
      const current = projectRef.current
      if (!current) return 'Something went wrong. Try again.'
      const result = await renameProject(current.id, name)
      if (!result.ok) return result.error
      if (projectRef.current?.id !== current.id) return null
      const latest = projectRef.current
      putProject({ ...latest, name: result.data.name, updated_at: result.data.updated_at })
      return null
    },
    [putProject],
  )

  return { status, project, ...tabs, save, open, close, edit, addFile, renameFile, removeFile, rename, retry, flush, settle }
}

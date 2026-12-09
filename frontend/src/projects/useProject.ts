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
  const inFlight = useRef(0)

  const refresh = useCallback(() => {
    let next: SaveState = SAVED
    if (failed.current.size > 0) {
      next = { state: 'failed', error: failed.current.values().next().value }
    } else if (unsaved.current.size > 0 || inFlight.current > 0) {
      next = { state: 'saving' }
    }
    if (next.state === saveRef.current.state && next.error === saveRef.current.error) return
    saveRef.current = next
    if (mounted.current) setSave(next)
  }, [])

  const putProject = useCallback((next: Project | null) => {
    projectRef.current = next
    setProject(next)
  }, [])

  // Sends one file's latest content now. Does not wait for the answer.
  const send = useCallback(
    (fileId: number, keepalive?: boolean) => {
      const timer = timers.current.get(fileId)
      if (timer !== undefined) clearTimeout(timer)
      timers.current.delete(fileId)
      const current = projectRef.current
      const file = current?.files.find((f) => f.id === fileId)
      if (!current || !file) return
      const content = file.content
      const revision = revisions.current.get(fileId) ?? 0
      const fits = utf8Size(JSON.stringify({ content })) < KEEPALIVE_MAX_BYTES
      failed.current.delete(fileId)
      inFlight.current += 1
      refresh()
      void updateFile(current.id, fileId, { content }, keepalive ? { keepalive: fits } : undefined).then((result) => {
        inFlight.current -= 1
        const stillThere = projectRef.current?.files.some((f) => f.id === fileId)
        if (stillThere && (revisions.current.get(fileId) ?? 0) === revision) {
          if (result.ok) unsaved.current.delete(fileId)
          else failed.current.set(fileId, result.error)
        }
        refresh()
      })
    },
    [refresh],
  )

  const flushNow = useCallback(
    (keepalive?: boolean) => {
      for (const fileId of [...timers.current.keys()]) send(fileId, keepalive)
    },
    [send],
  )

  useEffect(() => {
    mounted.current = true
    let cancelled = false
    revisions.current.clear()
    unsaved.current.clear()
    failed.current.clear()
    inFlight.current = 0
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
      flushNow()
      for (const timer of pending.values()) clearTimeout(timer)
      pending.clear()
      mounted.current = false
    }
  }, [id, flushNow, putProject])

  useEffect(() => {
    const onVisibility = () => {
      if (document.visibilityState === 'hidden') flushNow(true)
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
      if (!current) return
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

  const addFile = useCallback(
    async (name: string) => {
      const current = projectRef.current
      if (!current) return 'Something went wrong. Try again.'
      const result = await createFile(current.id, name)
      if (!result.ok) return result.error
      const latest = projectRef.current ?? current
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
      const latest = projectRef.current ?? current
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
      const stale = timers.current.get(fileId)
      if (stale !== undefined) clearTimeout(stale)
      timers.current.delete(fileId)
      revisions.current.delete(fileId)
      unsaved.current.delete(fileId)
      failed.current.delete(fileId)
      const latest = projectRef.current ?? current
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
      const latest = projectRef.current ?? current
      putProject({ ...latest, name: result.data.name, updated_at: result.data.updated_at })
      return null
    },
    [putProject],
  )

  return { status, project, ...tabs, save, open, close, edit, addFile, renameFile, removeFile, rename, retry, flush }
}

import { useCallback, useEffect, useRef, useState } from 'react'
import { getChat, sendChat } from './api'
import type { ChatMessage, ChatState } from './types'

export const POLL_MS = 5000
export const SLOW_MS = 10000
export const NOT_SAVED = 'Your latest changes are not saved yet. Press Try again in the top bar, then ask again.'

type Status = 'loading' | 'ready' | 'error'

// Refusals the server sends before it stores the question (apps/api/views/project_chat.py), so they
// leave no row behind. 401 is the client's own "signed out"; the 503 here is the one without `remaining`.
const NO_ROW = new Set([400, 401, 403, 404, 429, 503])

const newestPending = (messages: ChatMessage[]) => messages.at(-1)?.status === 'pending'

// Trims what Python's str.strip() trims (the server stores the question stripped), which is more
// than String.trim(): also U+001C to U+001F and U+0085. The question then reads back unchanged,
// so a fresh read of the chat can be matched against it.
// eslint-disable-next-line no-control-regex
const EDGE_SPACE = /^[\s\u001c-\u001f\u0085]+|[\s\u001c-\u001f\u0085]+$/g
export const normalise = (text: string) => text.replace(EDGE_SPACE, '')

// The chat of one project. Every answer from the server is checked against `epoch`, which moves on
// when the project changes or the hook unmounts, so nothing from an old project lands in a new one.
export function useProjectChat(projectId: number, settle: () => Promise<boolean>) {
  const [status, setStatus] = useState<Status>('loading')
  const [messages, setMessages] = useState<ChatMessage[]>([])
  const [remaining, setRemaining] = useState<number | null>(null)
  const [waiting, setWaiting] = useState(false)
  const [slow, setSlow] = useState(false)
  const [error, setError] = useState<string | null>(null)

  // A different project starts from scratch (state reset during render, not in an effect).
  const [loadedId, setLoadedId] = useState(projectId)
  if (loadedId !== projectId) {
    setLoadedId(projectId)
    setStatus('loading')
    setMessages([])
    setRemaining(null)
    setWaiting(false)
    setSlow(false)
    setError(null)
  }

  const epoch = useRef(0)
  const statusRef = useRef<Status>('loading')
  const messagesRef = useRef<ChatMessage[]>([])
  const waitingRef = useRef(false) // read by `send` before React has re-rendered
  // Ids for failed exchanges kept on screen before a reload gives their real ids; -1 is the pending one.
  const localId = useRef(-1)
  const pollTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  // True while the server may hold a row this screen has not shown (a send whose follow-up read
  // failed). The next send reads the chat first, and `resync` keeps trying in the background, so
  // that row cannot later pass for a new one, and the count left comes back into line.
  const stale = useRef(false)
  const syncTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const syncToken = useRef(0) // moves on when a resync stops, so a read already in flight is ignored
  const slowTimer = useRef<ReturnType<typeof setTimeout> | null>(null)

  const clearTimers = useCallback(() => {
    if (pollTimer.current !== null) clearTimeout(pollTimer.current)
    if (slowTimer.current !== null) clearTimeout(slowTimer.current)
    pollTimer.current = null
    slowTimer.current = null
  }, [])

  const putMessages = useCallback((next: ChatMessage[]) => {
    messagesRef.current = next
    setMessages(next)
  }, [])

  const putChat = useCallback(
    (data: ChatState) => {
      putMessages(data.messages)
      setRemaining(data.remaining)
    },
    [putMessages],
  )

  const beginWait = useCallback(() => {
    waitingRef.current = true
    setWaiting(true)
    setSlow(false)
    if (slowTimer.current !== null) clearTimeout(slowTimer.current)
    slowTimer.current = setTimeout(() => {
      slowTimer.current = null
      setSlow(true)
    }, SLOW_MS)
  }, [])

  const endWait = useCallback(() => {
    clearTimers()
    waitingRef.current = false
    setWaiting(false)
    setSlow(false)
  }, [clearTimers])

  // The awaited answer has come: the wait ends, and so does a sentence asking to wait for it.
  const arrived = useCallback(() => {
    setError(null)
    endWait()
  }, [endWait])

  // Re-reads the chat every POLL_MS until the newest message is no longer pending. A failed read
  // tries again at the next interval.
  const poll = useCallback(
    (id: number, at: number) => {
      const next = () => {
        pollTimer.current = setTimeout(() => {
          pollTimer.current = null
          void getChat(id).then((result) => {
            if (at !== epoch.current) return
            if (!result.ok) {
              next()
              return
            }
            putChat(result.data)
            if (newestPending(result.data.messages)) next()
            else arrived()
          })
        }, POLL_MS)
      }
      next()
    },
    [putChat, arrived],
  )

  // Applies a fresh read of the chat and keeps waiting while its newest message is pending.
  const follow = useCallback(
    (id: number, at: number, data: ChatState) => {
      putChat(data)
      if (newestPending(data.messages)) poll(id, at)
      else arrived()
    },
    [putChat, poll, arrived],
  )

  const stopResync = useCallback(() => {
    syncToken.current += 1
    if (syncTimer.current !== null) clearTimeout(syncTimer.current)
    syncTimer.current = null
  }, [])

  // Re-reads the chat every POLL_MS until a read succeeds, then shows it, waiting for its newest
  // message if that is still being answered. While a send is in progress it only tries again
  // later: the send reads the chat itself first.
  const resync = useCallback(
    (id: number, at: number) => {
      stopResync()
      const token = syncToken.current
      const next = () => {
        syncTimer.current = setTimeout(() => {
          syncTimer.current = null
          void getChat(id).then((result) => {
            if (at !== epoch.current || token !== syncToken.current || !stale.current) return
            if (!result.ok || waitingRef.current) {
              next()
              return
            }
            stale.current = false
            syncToken.current += 1
            if (newestPending(result.data.messages)) {
              beginWait()
              follow(id, at, result.data)
            } else putChat(result.data)
          })
        }, POLL_MS)
      }
      next()
    },
    [stopResync, putChat, beginWait, follow],
  )

  // A send's follow-up read failed: the server may hold a row this screen has not shown.
  const markStale = useCallback(
    (id: number, at: number) => {
      stale.current = true
      resync(id, at)
    },
    [resync],
  )

  useEffect(() => {
    const at = ++epoch.current
    clearTimers()
    stopResync()
    stale.current = false
    statusRef.current = 'loading'
    messagesRef.current = []
    waitingRef.current = false
    void getChat(projectId).then((result) => {
      if (at !== epoch.current) return
      if (!result.ok) {
        statusRef.current = 'error'
        setStatus('error')
        return
      }
      statusRef.current = 'ready'
      setStatus('ready')
      putChat(result.data)
      if (newestPending(result.data.messages)) {
        beginWait()
        poll(projectId, at)
      }
    })
    return () => {
      epoch.current += 1
      clearTimers()
      stopResync()
    }
  }, [projectId, clearTimers, stopResync, putChat, beginWait, poll])

  const send = useCallback(
    async (text: string): Promise<boolean> => {
      const question = normalise(text)
      if (!question || waitingRef.current || statusRef.current !== 'ready') return false
      const at = epoch.current
      const id = projectId
      setError(null)
      beginWait()

      const saved = await settle()
      if (at !== epoch.current) return false
      if (!saved) {
        setError(NOT_SAVED)
        endWait()
        return false
      }

      if (stale.current) {
        // Show what the server holds before sending, so a row it kept earlier is not taken for
        // this send's. If it cannot be read, sending now could not be checked either.
        const fresh = await getChat(id)
        if (at !== epoch.current) return false
        if (!fresh.ok) {
          setError(fresh.error)
          endWait()
          return false
        }
        stale.current = false
        stopResync()
        putChat(fresh.data)
      }

      const before = messagesRef.current
      const now = () => new Date().toISOString()
      putMessages([...before, { id: -1, question, say: '', files: [], status: 'pending', created_at: now() }])

      const result = await sendChat(id, question)
      if (at !== epoch.current) return false
      if (result.ok) {
        const { id: messageId, say, files } = result.data
        putMessages([...before, { id: messageId, question, say, files, status: 'answered', created_at: now() }])
        setRemaining(result.data.remaining)
        endWait()
        return true
      }
      if (result.status === 503 && result.remaining !== undefined) {
        // The server kept the question and marked it failed (only that 503 carries `remaining`):
        // it stays on screen as failed, as it reads after a reload.
        localId.current -= 1
        putMessages([...before, { id: localId.current, question, say: '', files: [], status: 'failed', created_at: now() }])
        setRemaining(result.remaining)
        endWait()
        return false
      }
      putMessages(before)

      // Whether a fresh read of the chat holds a message this send left on the server. Only rows
      // with this question count, so one sent from another tab or device is not taken for it. A
      // failed exchange kept on screen has a local id, so the server's copy of it looks new.
      const known = new Set(before.map((message) => message.id))
      const local = before.filter((message) => message.id < 0 && message.question === question).length
      const leftRow = (data: ChatState) =>
        data.messages.filter((message) => !known.has(message.id) && message.question === question).length > local

      if (result.status === 0 || result.status === 502 || result.status === 504) {
        // The request may have reached the server before the connection broke or
        // a proxy gave up waiting (Django never sends 502 or 504 itself): look for it.
        const check = await getChat(id)
        if (at !== epoch.current) return false
        if (check.ok && leftRow(check.data)) {
          follow(id, at, check.data)
          return true
        }
        if (check.ok) putChat(check.data)
        else markStale(id, at)
        setError(result.error)
        endWait()
        return false
      }

      if (result.status === 409) {
        // An earlier message is still being answered: show it and wait for it.
        setError(result.error)
        const check = await getChat(id)
        if (at !== epoch.current) return false
        if (check.ok) follow(id, at, check.data)
        else poll(id, at)
        return false
      }

      if (!NO_ROW.has(result.status)) {
        // The server may have kept the question: an unexpected error (a 500) marks its row failed.
        // Show the server's list, so the failed exchange is on screen as it reads after a reload,
        // and the next send's recovery check knows its real id. If the read fails too, the old
        // list stays for now and the chat is marked stale (see `stale`).
        const check = await getChat(id)
        if (at !== epoch.current) return false
        if (check.ok) {
          putChat(check.data)
          if (!leftRow(check.data)) {
            // Nothing of this send was kept: the sentence shows, and no other wait is taken on.
            setError(result.error)
            endWait()
            return false
          }
          // A failed exchange says so in the panel, as after a 503. One answered or still being
          // answered (the error came after the server kept it) counts as received.
          if (newestPending(check.data.messages)) {
            poll(id, at)
            return true
          }
          endWait()
          return check.data.messages.at(-1)?.status === 'answered'
        }
        markStale(id, at)
      }

      setError(result.error)
      if (result.remaining !== undefined) setRemaining(result.remaining)
      endWait()
      return false
    },
    [projectId, settle, beginWait, endWait, putMessages, putChat, follow, poll, markStale, stopResync],
  )

  return { status, messages, remaining, waiting, slow, error, send }
}

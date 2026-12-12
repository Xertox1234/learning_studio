import { useCallback, useEffect, useRef, useState } from 'react'
import { getChat, sendChat } from './api'
import type { ChatMessage, ChatState } from './types'

export const POLL_MS = 5000
export const SLOW_MS = 10000
export const NOT_SAVED = 'Your latest changes are not saved yet. Press Try again in the top bar, then ask again.'

type Status = 'loading' | 'ready' | 'error'

const newestPending = (messages: ChatMessage[]) => messages.at(-1)?.status === 'pending'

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
  const pollTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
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
            else endWait()
          })
        }, POLL_MS)
      }
      next()
    },
    [putChat, endWait],
  )

  // Applies a fresh read of the chat and keeps waiting while its newest message is pending.
  const follow = useCallback(
    (id: number, at: number, data: ChatState) => {
      putChat(data)
      if (newestPending(data.messages)) poll(id, at)
      else endWait()
    },
    [putChat, poll, endWait],
  )

  useEffect(() => {
    const at = ++epoch.current
    clearTimers()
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
    }
  }, [projectId, clearTimers, putChat, beginWait, poll])

  const send = useCallback(
    async (text: string): Promise<boolean> => {
      const question = text.trim()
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
      putMessages(before)

      if (result.status === 0 || result.status === 502 || result.status === 504) {
        // The request may have reached the server before the connection broke or
        // a proxy gave up waiting (Django never sends 502 or 504 itself): look for it.
        const known = new Set(before.map((message) => message.id))
        const check = await getChat(id)
        if (at !== epoch.current) return false
        if (check.ok && check.data.messages.some((message) => !known.has(message.id))) {
          follow(id, at, check.data)
          return true
        }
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

      setError(result.error)
      if (result.remaining !== undefined) setRemaining(result.remaining)
      endWait()
      return false
    },
    [projectId, settle, beginWait, endWait, putMessages, follow, poll],
  )

  return { status, messages, remaining, waiting, slow, error, send }
}

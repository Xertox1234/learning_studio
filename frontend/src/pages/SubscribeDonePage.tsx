import { useEffect, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { useAuth } from '../contexts/AuthContext'
import { confirmCheckout, fetchStatus } from '../services/billing'
import { usePageTitle } from '../utils/usePageTitle'

const POLL_MS = 3000
const POLL_TRIES = 5
const PAID = ['active', 'trialing']

export default function SubscribeDonePage() {
  usePageTitle('Subscription')
  const { checkAuth } = useAuth()
  const [params] = useSearchParams()
  const sessionId = params.get('session_id')
  const [done, setDone] = useState(false)
  // checkAuth is a new function on every render; a ref keeps the effect from re-running.
  const checkAuthRef = useRef(checkAuth)
  useEffect(() => {
    checkAuthRef.current = checkAuth
  })

  useEffect(() => {
    let cancelled = false
    let timer: ReturnType<typeof setTimeout> | undefined
    let tries = 0

    const succeed = () => {
      if (cancelled) return
      setDone(true)
      checkAuthRef.current()
    }
    const poll = () => {
      timer = setTimeout(async () => {
        tries += 1
        try {
          const s = await fetchStatus()
          if (cancelled) return
          if ('status' in s && s.status && PAID.includes(s.status)) return succeed()
        } catch {
          // try again on the next tick
        }
        if (!cancelled && tries < POLL_TRIES) poll()
      }, POLL_MS)
    }

    async function run() {
      if (sessionId) {
        try {
          const result = await confirmCheckout(sessionId)
          if (result.status && PAID.includes(result.status)) return succeed()
        } catch {
          // fall through to polling
        }
      }
      if (!cancelled) poll()
    }
    run()
    return () => {
      cancelled = true
      if (timer) clearTimeout(timer)
    }
  }, [sessionId])

  return (
    <main className="mx-auto max-w-3xl px-4 py-10">
      <h1 className="text-3xl font-medium tracking-tight text-head">Subscription</h1>
      <section className="mt-6 rounded-lg border border-edge bg-panel p-4">
        {done ? (
          <>
            <p role="status" className="text-default">You're subscribed. The AI tutor is back.</p>
            <Link to="/courses" className="mt-4 inline-block font-medium text-head underline underline-offset-2 hover:text-accent">
              Go to your courses
            </Link>
          </>
        ) : (
          <p role="status" className="text-default">Your payment is still being confirmed. This page will update.</p>
        )}
      </section>
    </main>
  )
}

import { useEffect, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { CircleCheck, Clock, LoaderCircle } from 'lucide-react'
import { useAuth } from '../contexts/AuthContext'
import { confirmCheckout, fetchStatus } from '../services/billing'
import { usePageTitle } from '../utils/usePageTitle'
import { panelClass, primaryClass, titleClass } from './subscribeStyles'

const POLL_MS = 3000
const POLL_TRIES = 5
const PAID = ['active', 'trialing']

export default function SubscribeDonePage() {
  usePageTitle('Subscription')
  const { checkAuth } = useAuth()
  const [params] = useSearchParams()
  const sessionId = params.get('session_id')
  const [done, setDone] = useState(false)
  const [gaveUp, setGaveUp] = useState(false)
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
        if (cancelled) return
        if (tries < POLL_TRIES) poll()
        else setGaveUp(true)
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
    <div className="mx-auto max-w-3xl px-4 py-10 sm:py-12">
      <h1 className={titleClass}>Subscription</h1>
      <section className={`mt-6 ${panelClass}`}>
        {done ? (
          <>
            <p role="status" className="flex items-start gap-2 text-strong">
              <CircleCheck aria-hidden className="mt-0.5 h-5 w-5 flex-none text-success" />
              You're subscribed. The AI tutor is back.
            </p>
            <Link to="/courses" className={`mt-5 ${primaryClass}`}>
              Go to your courses
            </Link>
          </>
        ) : gaveUp ? (
          <p role="status" className="flex items-start gap-2 text-default">
            <Clock aria-hidden className="mt-0.5 h-5 w-5 flex-none text-muted" />
            <span>
              Your payment is still being confirmed. It can take a few minutes. Check the{' '}
              <Link to="/subscribe" className="font-semibold text-accent underline underline-offset-2">
                Subscription page
              </Link>{' '}
              again soon.
            </span>
          </p>
        ) : (
          <p role="status" className="flex items-start gap-2 text-default">
            <LoaderCircle aria-hidden className="mt-0.5 h-5 w-5 flex-none text-accent motion-safe:animate-spin" />
            Your payment is still being confirmed. This page will update.
          </p>
        )}
      </section>
    </div>
  )
}

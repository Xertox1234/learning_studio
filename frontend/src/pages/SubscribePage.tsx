import { useEffect, useState } from 'react'
import {
  fetchPlans, fetchStatus, formatPrice, openPortal, startCheckout,
  type BillingStatus, type Plan,
} from '../services/billing'
import { usePageTitle } from '../utils/usePageTitle'

// Statuses for which the backend refuses a new checkout.
const SUBSCRIBED = ['active', 'trialing', 'past_due', 'unpaid', 'paused']
const ERROR_TEXT = 'Something went wrong. Try again.'

type View =
  | { kind: 'loading' }
  | { kind: 'unconfigured' }
  | { kind: 'error' }
  | { kind: 'plans'; plans: Plan[] }
  | { kind: 'subscribed'; status: BillingStatus }

function formatDate(iso: string): string {
  return new Date(iso).toLocaleDateString(undefined, { day: 'numeric', month: 'long', year: 'numeric' })
}

const buttonClass =
  'min-h-11 rounded-md bg-accent px-4 text-sm font-medium text-on-accent hover:opacity-90 disabled:opacity-60'

export default function SubscribePage() {
  usePageTitle('Subscription')
  const [view, setView] = useState<View>({ kind: 'loading' })
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    let cancelled = false
    async function load() {
      try {
        const status = await fetchStatus()
        if (cancelled) return
        if ('configured' in status) return setView({ kind: 'unconfigured' })
        if (status.status && SUBSCRIBED.includes(status.status)) {
          return setView({ kind: 'subscribed', status })
        }
        const plans = await fetchPlans()
        if (cancelled) return
        setView('plans' in plans ? { kind: 'plans', plans: plans.plans } : { kind: 'unconfigured' })
      } catch {
        if (!cancelled) setView({ kind: 'error' })
      }
    }
    load()
    return () => {
      cancelled = true
    }
  }, [])

  async function go(getUrl: () => Promise<string>) {
    setBusy(true)
    setFailed(false)
    try {
      window.location.assign(await getUrl())
    } catch {
      setFailed(true)
      setBusy(false)
    }
  }

  return (
    <main className="mx-auto max-w-3xl px-4 py-10">
      <h1 className="text-3xl font-medium tracking-tight text-head">Subscription</h1>
      {view.kind === 'loading' && <p className="mt-6 text-default">Loading…</p>}
      {view.kind === 'unconfigured' && <p className="mt-6 text-default">Subscriptions are not open yet.</p>}
      {view.kind === 'error' && <p role="alert" className="mt-6 text-default">{ERROR_TEXT}</p>}
      {view.kind === 'subscribed' && (
        <section className="mt-6 rounded-lg border border-edge bg-panel p-4">
          {view.status.current_period_end && (
            <p className="text-default">
              {view.status.cancel_at_period_end ? 'Your subscription ends on ' : 'Your subscription renews on '}
              {formatDate(view.status.current_period_end)}.
            </p>
          )}
          <button type="button" className={`mt-4 ${buttonClass}`} disabled={busy} onClick={() => go(openPortal)}>
            Manage billing
          </button>
        </section>
      )}
      {view.kind === 'plans' && (
        <>
          <ul className="mt-6 grid gap-4 sm:grid-cols-2">
            {view.plans.map((plan) => (
              <li key={plan.id} className="rounded-lg border border-edge bg-panel p-4">
                <h2 className="text-xl font-semibold text-head">{plan.product_name}</h2>
                <p className="mt-2 text-default">{formatPrice(plan)}</p>
                <button
                  type="button"
                  className={`mt-4 ${buttonClass}`}
                  disabled={busy}
                  onClick={() => go(() => startCheckout(plan.id))}
                >
                  Subscribe
                </button>
              </li>
            ))}
          </ul>
          <p className="mt-4 text-sm text-default">Renews automatically. Cancel any time from Manage billing.</p>
        </>
      )}
      {failed && <p role="alert" className="mt-4 text-default">{ERROR_TEXT}</p>}
    </main>
  )
}

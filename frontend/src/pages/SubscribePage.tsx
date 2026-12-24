import { useEffect, useState } from 'react'
import {
  fetchPlans, fetchStatus, formatPrice, isPriced, openPortal, requireStripeUrl, startCheckout,
  type BillingStatus, type PricedPlan,
} from '../services/billing'
import { CircleAlert } from 'lucide-react'
import { usePageTitle } from '../utils/usePageTitle'
import { panelClass, primaryClass, titleClass } from './subscribeStyles'

// Statuses for which the backend refuses a new checkout.
const SUBSCRIBED = ['active', 'trialing', 'past_due', 'unpaid', 'paused']
const ERROR_TEXT = 'Something went wrong. Try again.'
const PAYMENT_FAILED_TEXT = "Your last payment didn't go through. Update your card in Manage billing."
const PAUSED_TEXT = 'Your subscription is paused.'

type View =
  | { kind: 'loading' }
  | { kind: 'unconfigured' }
  | { kind: 'error' }
  | { kind: 'plans'; plans: PricedPlan[] }
  | { kind: 'subscribed'; status: BillingStatus }

function formatDate(iso: string): string {
  return new Date(iso).toLocaleDateString(undefined, { day: 'numeric', month: 'long', year: 'numeric' })
}

function ErrorLine({ className = '' }: { className?: string }) {
  return (
    <p role="alert" className={`flex items-start gap-2 text-default ${className}`}>
      <CircleAlert aria-hidden className="mt-0.5 h-5 w-5 flex-none text-danger" />
      {ERROR_TEXT}
    </p>
  )
}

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
        setView('plans' in plans ? { kind: 'plans', plans: plans.plans.filter(isPriced) } : { kind: 'unconfigured' })
      } catch {
        if (!cancelled) setView({ kind: 'error' })
      }
    }
    load()
    return () => {
      cancelled = true
    }
  }, [])

  // Back from Stripe through the browser's page cache, the page is restored as it
  // was left, buttons still disabled; make them usable again.
  useEffect(() => {
    const reset = () => setBusy(false)
    window.addEventListener('pageshow', reset)
    return () => window.removeEventListener('pageshow', reset)
  }, [])

  async function go(getUrl: () => Promise<string>) {
    setBusy(true)
    setFailed(false)
    try {
      window.location.assign(requireStripeUrl(await getUrl()))
    } catch {
      setFailed(true)
      setBusy(false)
    }
  }

  return (
    <div className="mx-auto max-w-3xl px-4 py-10 sm:py-12">
      <h1 className={titleClass}>Subscription</h1>
      {view.kind === 'loading' && <p role="status" className="mt-6 text-muted">Loading…</p>}
      {view.kind === 'unconfigured' && <p className="mt-6 text-default">Subscriptions are not open yet.</p>}
      {view.kind === 'error' && <ErrorLine className="mt-6" />}
      {view.kind === 'subscribed' && (
        <section className={`mt-6 ${panelClass}`}>
          {(view.status.status === 'past_due' || view.status.status === 'unpaid') && (
            <p className="text-default">{PAYMENT_FAILED_TEXT}</p>
          )}
          {view.status.status === 'paused' && <p className="text-default">{PAUSED_TEXT}</p>}
          {(view.status.status === 'active' || view.status.status === 'trialing') && view.status.current_period_end && (
            <p className="text-default">
              {view.status.cancel_at_period_end ? 'Your subscription ends on ' : 'Your subscription renews on '}
              {formatDate(view.status.current_period_end)}.
            </p>
          )}
          <button
            type="button"
            className={`mt-5 ${primaryClass}`}
            disabled={busy}
            aria-busy={busy || undefined}
            onClick={() => go(openPortal)}
          >
            Manage billing
          </button>
        </section>
      )}
      {view.kind === 'plans' && (
        <>
          <ul className="mt-6 grid gap-4 sm:grid-cols-2">
            {view.plans.map((plan) => (
              <li key={plan.id} className={`flex flex-col ${panelClass}`}>
                <h2 className="text-lg leading-[26px] font-semibold text-strong">{plan.product_name}</h2>
                <p className="mt-1 text-lg tabular-nums text-default">{formatPrice(plan)}</p>
                <button
                  type="button"
                  className={`mt-5 self-start ${primaryClass}`}
                  disabled={busy}
                  aria-busy={busy || undefined}
                  onClick={() => go(() => startCheckout(plan.id))}
                >
                  Subscribe
                </button>
              </li>
            ))}
          </ul>
          <p className="mt-4 text-sm text-muted">Renews automatically. Cancel any time from Manage billing.</p>
        </>
      )}
      {failed && <ErrorLine className="mt-4" />}
    </div>
  )
}

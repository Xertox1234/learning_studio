import { apiRequest } from '../utils/api'

export type Plan = {
  id: string
  product_name: string
  unit_amount: number | null
  currency: string
  interval: string | null
  interval_count: number | null
}

/** A plan that can be shown and bought: Stripe gave it an amount and an interval. */
export type PricedPlan = Plan & { unit_amount: number; interval: string; interval_count: number }

export function isPriced(plan: Plan): plan is PricedPlan {
  return plan.unit_amount !== null && plan.interval !== null && plan.interval_count !== null
}

export type BillingStatus = {
  status: string | null
  current_period_end?: string | null
  cancel_at_period_end?: boolean
  price_id?: string
}

export type NotConfigured = { configured: false }

const BASE = '/api/v1/billing'

async function failure(response: Response, what: string): Promise<Error> {
  let detail = ''
  try {
    const body = await response.json()
    if (body && typeof body.detail === 'string') detail = body.detail
  } catch {
    // no JSON body
  }
  return new Error(detail || `${what} failed (${response.status})`)
}

export async function fetchPlans(): Promise<NotConfigured | { configured: true; plans: Plan[] }> {
  const response = await apiRequest(`${BASE}/plans/`)
  if (response.status === 503) return { configured: false }
  if (!response.ok) throw await failure(response, 'Loading plans')
  const data = await response.json()
  return { configured: true, plans: data.plans as Plan[] }
}

export async function fetchStatus(): Promise<BillingStatus | NotConfigured> {
  const response = await apiRequest(`${BASE}/status/`)
  if (response.status === 503) return { configured: false }
  if (!response.ok) throw await failure(response, 'Loading subscription')
  return (await response.json()) as BillingStatus
}

async function postForUrl(path: string, body: object | undefined, what: string): Promise<string> {
  const response = await apiRequest(`${BASE}/${path}`, {
    method: 'POST',
    ...(body ? { body: JSON.stringify(body) } : {}),
  })
  if (!response.ok) throw await failure(response, what)
  const data = await response.json()
  if (typeof data.url !== 'string') throw new Error(`${what} returned no URL`)
  return data.url
}

const STRIPE_HOSTS = ['checkout.stripe.com', 'billing.stripe.com']

/**
 * The URL, if it is https on a Stripe page we send people to; throws otherwise.
 * A custom Stripe domain would have to be added to STRIPE_HOSTS.
 */
export function requireStripeUrl(url: string): string {
  const { protocol, hostname } = new URL(url)
  if (protocol !== 'https:' || !STRIPE_HOSTS.includes(hostname)) {
    throw new Error('Refused to redirect: not a Stripe URL')
  }
  return url
}

export function startCheckout(priceId: string): Promise<string> {
  return postForUrl('checkout/', { price_id: priceId }, 'Checkout')
}

export function openPortal(): Promise<string> {
  return postForUrl('portal/', undefined, 'Billing portal')
}

export async function confirmCheckout(
  sessionId: string,
): Promise<{ status: string | null; can_use_ai: boolean }> {
  const response = await apiRequest(`${BASE}/checkout/confirm/`, {
    method: 'POST',
    body: JSON.stringify({ session_id: sessionId }),
  })
  if (!response.ok) throw await failure(response, 'Confirming payment')
  return await response.json()
}

export function formatPrice(plan: PricedPlan, locale?: string): string {
  const format = new Intl.NumberFormat(locale, { style: 'currency', currency: plan.currency.toUpperCase() })
  // Stripe sends amounts in the currency's minor unit: pence for GBP, whole yen for JPY.
  const digits = format.resolvedOptions().maximumFractionDigits ?? 2
  const amount = format.format(plan.unit_amount / 10 ** digits)
  const unit = plan.interval
  const every = plan.interval_count === 1 ? `per ${unit}` : `every ${plan.interval_count} ${unit}s`
  return `${amount} ${every}`
}

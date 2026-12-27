import type { Location } from 'react-router-dom'

const DEFAULT_PAGE = '/dashboard'

/**
 * Where to go after signing in: the page that asked for it, or the dashboard.
 *
 * The page comes from the router's state (`from`), or from `?next=` when the
 * session ended and the browser loaded /login afresh. Anyone can write a link
 * with `?next=`, so only an address on this site counts.
 */
export function afterSignIn({ state, search }: Pick<Location, 'state' | 'search'>): string {
  const from = state?.from
  const wanted: string | null = from?.pathname
    ? `${from.pathname}${from.search ?? ''}${from.hash ?? ''}`
    : new URLSearchParams(search).get('next')
  if (!wanted?.startsWith('/')) return DEFAULT_PAGE

  let url: URL
  try {
    url = new URL(wanted, window.location.origin)
  } catch {
    return DEFAULT_PAGE
  }
  // "/.//evil.example" is on this site, but its cleaned-up path is another site's address.
  if (url.origin !== window.location.origin || url.pathname.startsWith('//')) return DEFAULT_PAGE
  if (/^\/(login|register)\/?$/.test(url.pathname)) return DEFAULT_PAGE
  return url.pathname + url.search + url.hash
}

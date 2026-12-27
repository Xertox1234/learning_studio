import { lazy, type ComponentType } from 'react'

const RELOADED_AT = 'page-code-reloaded-at'
const ONCE_IN_MS = 30_000

/**
 * React.lazy for a page. A deploy replaces the files a page's code is in, so a
 * tab opened before it asks for one that is gone. Reloading gets the new app at
 * the address already in the bar. Only once in a while: if the reload did not
 * help, or the browser is offline, the error goes to the error screen.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- as React.lazy's own type
export function lazyPage<T extends ComponentType<any>>(load: () => Promise<{ default: T }>, reload = () => window.location.reload()) {
  return lazy(() => load().catch((error: unknown) => retryByReload<T>(error, reload)))
}

export function retryByReload<T>(error: unknown, reload: () => void): Promise<{ default: T }> {
  try {
    const last = Number(sessionStorage.getItem(RELOADED_AT))
    if (!navigator.onLine || Date.now() - last < ONCE_IN_MS) throw error
    sessionStorage.setItem(RELOADED_AT, String(Date.now()))
  } catch {
    // Also when storage is blocked: without it, nothing would stop a loop.
    return Promise.reject(error)
  }
  reload()
  // Keep the spinner up until the browser has left the page.
  return new Promise(() => {})
}

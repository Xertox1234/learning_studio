import { useSyncExternalStore } from 'react'

const QUERY = '(min-width: 768px)'
const hasMatchMedia = () => typeof window.matchMedia === 'function'

// One MediaQueryList per matchMedia function, so reading the snapshot does not build a new one each time.
let cached: { fn: typeof window.matchMedia; list: MediaQueryList } | null = null
function queryList(): MediaQueryList {
  if (!cached || cached.fn !== window.matchMedia) cached = { fn: window.matchMedia, list: window.matchMedia(QUERY) }
  return cached.list
}

function subscribe(onChange: () => void): () => void {
  if (!hasMatchMedia()) return () => {}
  const query = queryList()
  query.addEventListener('change', onChange)
  return () => query.removeEventListener('change', onChange)
}

// True from the md breakpoint up. Without matchMedia (tests, very old browsers) it answers true,
// which shows every pane.
export function useIsDesktop(): boolean {
  return useSyncExternalStore(
    subscribe,
    () => (hasMatchMedia() ? queryList().matches : true),
    () => true,
  )
}

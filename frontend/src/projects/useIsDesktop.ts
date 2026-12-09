import { useSyncExternalStore } from 'react'

const QUERY = '(min-width: 768px)'
const hasMatchMedia = () => typeof window.matchMedia === 'function'

function subscribe(onChange: () => void): () => void {
  if (!hasMatchMedia()) return () => {}
  const query = window.matchMedia(QUERY)
  query.addEventListener('change', onChange)
  return () => query.removeEventListener('change', onChange)
}

// True from the md breakpoint up. Without matchMedia (tests, very old browsers) it answers true,
// which shows every pane.
export function useIsDesktop(): boolean {
  return useSyncExternalStore(
    subscribe,
    () => (hasMatchMedia() ? window.matchMedia(QUERY).matches : true),
    () => true,
  )
}

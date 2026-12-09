import { createContext, useContext, useEffect } from 'react'

export interface Visibility {
  suppressed: boolean
  setSuppressed: (value: boolean) => void
}

export const VisibilityContext = createContext<Visibility>({
  suppressed: false,
  setSuppressed: () => {},
})

export function useUpgradeBannerSuppressed(): boolean {
  return useContext(VisibilityContext).suppressed
}

/**
 * Call from a page where the banner's note is wrong (a free course: its tutor is
 * scripted for everyone). Hides the banner while the page is mounted.
 */
export function useSuppressUpgradeBanner(suppress: boolean): void {
  const { setSuppressed } = useContext(VisibilityContext)
  useEffect(() => {
    if (!suppress) return
    setSuppressed(true)
    return () => setSuppressed(false)
  }, [suppress, setSuppressed])
}

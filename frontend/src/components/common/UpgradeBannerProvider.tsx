import { useMemo, useState, type ReactNode } from 'react'
import { VisibilityContext } from './upgradeBannerVisibility'

/** Held by the layout: a page that can't use the banner's note asks it to hide. */
export function UpgradeBannerProvider({ children }: { children: ReactNode }) {
  const [suppressed, setSuppressed] = useState(false)
  const value = useMemo(() => ({ suppressed, setSuppressed }), [suppressed])
  return <VisibilityContext.Provider value={value}>{children}</VisibilityContext.Provider>
}

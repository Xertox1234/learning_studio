import { useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { Info } from 'lucide-react'
import { useAuth } from '../../contexts/AuthContext'
import { UPGRADE_NOTE } from '../step-player/tutorMode'
import { useUpgradeBannerSuppressed } from './upgradeBannerVisibility'

const DISMISS_KEY = 'upgrade-banner-dismissed'

function wasDismissed(): boolean {
  try {
    return sessionStorage.getItem(DISMISS_KEY) === '1'
  } catch {
    return false
  }
}

/**
 * One calm row under the header for a learner whose free AI help has ended.
 * Subscribe leads to the plan page; Dismiss hides it for the browser session;
 * the layout moves focus to <main> afterwards.
 */
export default function UpgradeBanner({ onDismiss }: { onDismiss?: () => void }) {
  const { user } = useAuth() as { user?: { can_use_ai?: boolean } | null }
  const { pathname } = useLocation()
  const [dismissed, setDismissed] = useState(wasDismissed)
  const suppressed = useUpgradeBannerSuppressed()

  const onExercise = pathname.startsWith('/exercises/') || pathname.startsWith('/step-exercises/')
  if (user?.can_use_ai !== false || onExercise || suppressed || dismissed) return null

  const dismiss = () => {
    try {
      sessionStorage.setItem(DISMISS_KEY, '1')
    } catch {
      // Private mode: it still hides for this page view.
    }
    setDismissed(true)
    onDismiss?.()
  }

  return (
    <div role="status" className="bg-wash border-b border-edge">
      {/* The Navbar's own column, so the banner's edges line up with the brand mark and the page. */}
      <div className="container-custom flex items-start gap-3">
        <Info aria-hidden className="mt-3 h-5 w-5 flex-none text-accent" />
        <p className="flex-1 py-3 text-[15px] leading-6 text-strong">{UPGRADE_NOTE}</p>
        <Link to="/subscribe" className="inline-flex min-h-11 flex-none items-center px-2 text-[15px] font-medium text-head underline underline-offset-2 hover:text-accent">
          Subscribe
        </Link>
        <button
          type="button"
          onClick={dismiss}
          className="min-h-11 flex-none px-2 text-[15px] font-medium text-head underline underline-offset-2 hover:text-accent"
        >
          Dismiss
        </button>
      </div>
    </div>
  )
}

import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { Code2 } from 'lucide-react'
import '../home/landing.css'
import './auth.css'

interface AuthShellProps {
  title: string
  /** The line under the title, usually the way to the other form. */
  sub: ReactNode
  /** A wider pane, for the sign-up form's two-up name fields. */
  wide?: boolean
  children: ReactNode
}

/**
 * The frame both sign-in and sign-up sit in: the landing page's ground, the
 * site's name as the way home (these pages have no site bar), and one pane.
 * It always uses the midnight theme, as the landing page does.
 */
export default function AuthShell({ title, sub, wide = false, children }: AuthShellProps) {
  return (
    <div className={wide ? 'auth auth--wide' : 'auth'} data-theme="midnight">
      <Link to="/" className="auth__brand">
        <Code2 aria-hidden="true" />
        Learning Studio
      </Link>
      <main className="auth__main">
        <div className="auth__pane lp-glass">
          <h1 className="auth__title">{title}</h1>
          <p className="auth__sub">{sub}</p>
          {children}
        </div>
      </main>
    </div>
  )
}

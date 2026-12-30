import React from 'react'
import { Link } from 'react-router-dom'
import { Code2 } from 'lucide-react'
import { useAuth } from '../../contexts/AuthContext'
import { playgroundIsOn } from '../../utils/siteFeatures'

export default function Footer() {
  const { user } = useAuth()
  const currentYear = new Date().getFullYear()

  // Only pages that exist. Add a link here when its page is built.
  const footerLinks = {
    Learn: [
      { name: 'Courses', href: '/courses' },
      // Members only: a signed-out visitor is sent to log in first.
      { name: 'Exercises', href: '/exercises' },
      ...(playgroundIsOn() ? [{ name: 'Playground', href: '/playground' }] : []),
    ],
    Community: [
      { name: 'Forum', href: '/forum' },
      { name: 'Blog', href: '/blog' },
    ],
    Account: user
      ? [{ name: 'Dashboard', href: '/dashboard' }]
      : [
          { name: 'Log in', href: '/login' },
          { name: 'Sign up', href: '/register' },
        ],
  }

  return (
    <footer className="bg-footer border-t border-edge mt-auto">
      <div className="container-custom py-12">
        <div className="grid grid-cols-3 md:grid-cols-5 gap-8">
          {/* Brand */}
          <div className="col-span-3 md:col-span-2">
            <Link to="/" className="inline-flex items-center space-x-2 mb-4">
              <Code2 className="h-8 w-8 text-accent" />
              <span className="text-xl font-bold text-head">Learning Studio</span>
            </Link>
            <p className="text-sm text-muted max-w-xs">
              Short lessons in Python, JavaScript, TypeScript, SQL and HTML, with real code to run and a tutor
              beside you.
            </p>
          </div>

          {/* Links */}
          {Object.entries(footerLinks).map(([category, links]) => (
            <div key={category}>
              <h3 className="font-semibold mb-3 text-head">{category}</h3>
              <ul className="space-y-1">
                {links.map((link) => (
                  <li key={link.name}>
                    <Link
                      to={link.href}
                      className="inline-flex min-h-9 items-center text-sm text-muted hover:text-strong transition-colors"
                    >
                      {link.name}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>

        {/* Bottom */}
        <div className="mt-12 pt-8 border-t border-edge">
          <p className="flex flex-wrap items-center gap-x-6 gap-y-1 text-sm text-muted">
            <span>© {currentYear} Learning Studio</span>
            <Link to="/privacy" className="inline-flex min-h-9 items-center hover:text-strong transition-colors">
              Privacy Policy
            </Link>
            <Link to="/terms" className="inline-flex min-h-9 items-center hover:text-strong transition-colors">
              Terms of Service
            </Link>
          </p>
        </div>
      </div>
    </footer>
  )
}

import { useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { useAuth } from '../../contexts/AuthContext'
import { AccountError, confirmEmailChange } from '../../services/account'
import { usePageTitle } from '../../utils/usePageTitle'
import { panelClass, primaryClass, titleClass } from '../subscribeStyles'
import { linkClass } from './accountStyles'

/**
 * Where the link in a "confirm your new email address" email leads. A button,
 * not at once on loading, so that nothing which merely opens links uses it up.
 */
export default function ConfirmEmailPage() {
  usePageTitle('Confirm your new email address')
  const [params] = useSearchParams()
  const { user, updateUser } = useAuth()
  const [email, setEmail] = useState('')
  const [error, setError] = useState('')
  const sending = useRef(false)

  async function confirm() {
    if (sending.current) return
    sending.current = true
    setError('')
    try {
      const answer = await confirmEmailChange(params.get('token') ?? '')
      updateUser({ email: answer.email })
      setEmail(answer.email)
    } catch (failure) {
      setError(failure instanceof AccountError ? failure.message : 'Something went wrong. Please try again.')
    } finally {
      sending.current = false
    }
  }

  return (
    <div className="mx-auto max-w-2xl px-4 py-10 sm:py-12">
      <h1 className={titleClass}>Confirm your new email address</h1>
      <section className={`mt-6 break-words text-default ${panelClass}`}>
        <div role="status">
          {email && <p>Done. You now sign in with <strong className="text-strong">{email}</strong>.</p>}
        </div>
        {!email && (
          <>
            <p>
              You are signed in as <strong className="text-strong">{user?.username}</strong>. Confirm to use the address
              this link was sent to instead of {user?.email}.
            </p>
            <button type="button" onClick={() => void confirm()} className={`mt-5 ${primaryClass}`}>
              Confirm address
            </button>
          </>
        )}
        <p role="alert" className="mt-4 text-strong empty:hidden">{error}</p>
        <p className="mt-4"><Link to="/account" className={linkClass}>Go to your account</Link></p>
      </section>
    </div>
  )
}

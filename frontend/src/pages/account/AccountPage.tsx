import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { toast } from 'react-hot-toast'
import { CircleCheck } from 'lucide-react'
import { useAuth } from '../../contexts/AuthContext'
import {
  AccountError, changePassword, deleteAccount, fetchAccount, requestEmailChange, resendConfirmation, saveName,
  type Account,
} from '../../services/account'
import { usePageTitle } from '../../utils/usePageTitle'
import { panelClass, titleClass } from '../subscribeStyles'
import AccountForm, { type Field } from './AccountForm'
import { dangerClass, linkClass, secondaryClass } from './accountStyles'

const ACCOUNT_KEY = ['account']

const currentPassword: Field = {
  name: 'current_password',
  label: 'Current password',
  type: 'password',
  autoComplete: 'current-password',
  required: true,
}

function Panel({ title, done, children }: { title: string; done?: string; children: ReactNode }) {
  return (
    <section aria-label={title} className={panelClass}>
      <h2 className="text-lg leading-[26px] font-semibold text-strong">{title}</h2>
      {children}
      {/* Always there, so that a screen reader hears the words arrive. */}
      <div role="status">
        {done && (
          <p className="mt-4 flex items-start gap-2 text-default">
            <CircleCheck aria-hidden className="mt-0.5 h-5 w-5 flex-none text-success" />
            {done}
          </p>
        )}
      </div>
    </section>
  )
}

/** A form behind a button. Closing it gives the focus back to the button. */
function useOpenForm() {
  const [open, setOpen] = useState(false)
  const button = useRef<HTMLButtonElement>(null)
  const closed = useRef(false)
  useEffect(() => {
    if (!open && closed.current) button.current?.focus()
    closed.current = open
  }, [open])
  return { open, setOpen, button }
}

function NamePanel({ account }: { account: Account }) {
  const { updateUser } = useAuth()
  const queryClient = useQueryClient()
  const [done, setDone] = useState('')

  return (
    <Panel title="Name" done={done}>
      <p className="mt-2 text-default">
        Your username is <strong className="text-strong">{account.username}</strong>. Other members see it in the forum,
        and it cannot be changed. Your name is only used to greet you.
      </p>
      <AccountForm
        fields={[
          { name: 'first_name', label: 'First name', initial: account.first_name, autoComplete: 'given-name', maxLength: 150 },
          { name: 'last_name', label: 'Last name', initial: account.last_name, autoComplete: 'family-name', maxLength: 150 },
        ]}
        submitLabel="Save name"
        onSubmit={async (values) => {
          setDone('')
          const { first_name, last_name } = await saveName({ first_name: values.first_name, last_name: values.last_name })
          updateUser({ first_name, last_name })
          queryClient.setQueryData<Account>(ACCOUNT_KEY, (old) => old && { ...old, first_name, last_name })
          setDone('Your name is saved.')
        }}
      />
    </Panel>
  )
}

function EmailPanel({ account }: { account: Account }) {
  const { open, setOpen, button } = useOpenForm()
  const queryClient = useQueryClient()
  const [done, setDone] = useState('')
  const [resendError, setResendError] = useState('')
  const resending = useRef(false)

  async function resend() {
    if (resending.current) return
    resending.current = true
    setDone('')
    setResendError('')
    try {
      const { email_confirmed } = await resendConfirmation()
      if (email_confirmed) await queryClient.invalidateQueries({ queryKey: ACCOUNT_KEY })
      setDone(email_confirmed ? 'Your address is already confirmed.' : `We sent a link to ${account.email}. Open it to confirm your address.`)
    } catch (error) {
      setResendError(error instanceof AccountError ? error.message : 'Something went wrong. Please try again.')
    } finally {
      resending.current = false
    }
  }

  return (
    <Panel title="Email address" done={done}>
      <p className="mt-2 break-words text-default">
        You sign in with <strong className="text-strong">{account.email}</strong>.
      </p>
      {!account.email_confirmed && (
        <div className="mt-4 rounded-2xl border border-edge-strong bg-wash p-4 text-default">
          <p>
            This address is not confirmed yet. Open the link in the email we sent you. The free trial of the AI tutor
            starts working once it is confirmed.
          </p>
          <button type="button" onClick={() => void resend()} className={`mt-2 min-h-11 ${linkClass}`}>
            Send the link again
          </button>
          <p role="alert" className="text-strong">{resendError}</p>
        </div>
      )}
      {open ? (
        <AccountForm
          autoFocus
          fields={[
            {
              name: 'email', label: 'New email address', type: 'email', autoComplete: 'email', required: true,
              note: 'We send a link to this address. Your account changes when you open it.',
            },
            currentPassword,
          ]}
          submitLabel="Send link"
          onCancel={() => setOpen(false)}
          onSubmit={async ({ email, current_password }) => {
            const { sent_to } = await requestEmailChange({ email, current_password })
            setDone(`We sent a link to ${sent_to}. Open it in this browser within 24 hours to finish.`)
            setOpen(false)
          }}
        />
      ) : (
        <button
          ref={button}
          type="button"
          className={`mt-5 ${secondaryClass}`}
          onClick={() => { setDone(''); setOpen(true) }}
        >
          Change email address
        </button>
      )}
    </Panel>
  )
}

function PasswordPanel({ account }: { account: Account }) {
  const { open, setOpen, button } = useOpenForm()
  const [done, setDone] = useState('')

  return (
    <Panel title="Password" done={done}>
      {open ? (
        <AccountForm
          autoFocus
          fields={[
            currentPassword,
            {
              name: 'new_password', label: 'New password', type: 'password', autoComplete: 'new-password', required: true,
              note: 'At least 8 characters, and not only numbers.',
            },
            { name: 'repeat', label: 'New password again', type: 'password', autoComplete: 'new-password', required: true },
          ]}
          submitLabel="Change password"
          check={({ new_password, repeat }): Record<string, string> =>
            new_password === repeat ? {} : { repeat: 'The two new passwords are not the same.' }}
          onCancel={() => setOpen(false)}
          onSubmit={async ({ current_password, new_password }) => {
            await changePassword({ current_password, new_password })
            setDone('Your password is changed. Your other devices have been signed out.')
            setOpen(false)
          }}
        >
          <p className="text-default">
            Your other devices will be signed out. Forgotten your password?{' '}
            <a href="/accounts/password/reset/" className={linkClass}>Get a reset link by email</a>.
          </p>
          {/* Tells a password manager which account the new password is for. */}
          <input type="text" autoComplete="username" value={account.email} readOnly hidden />
        </AccountForm>
      ) : (
        <button
          ref={button}
          type="button"
          className={`mt-5 ${secondaryClass}`}
          onClick={() => { setDone(''); setOpen(true) }}
        >
          Change password
        </button>
      )}
    </Panel>
  )
}

function DeletePanel({ account }: { account: Account }) {
  const { open, setOpen, button } = useOpenForm()
  const { logout } = useAuth()
  const navigate = useNavigate()

  if (!account.can_delete) {
    return (
      <Panel title="Delete account">
        <p className="mt-2 text-default">This is a staff account. It can only be deleted in the admin.</p>
      </Panel>
    )
  }
  return (
    <Panel title="Delete account">
      {open ? (
        <AccountForm
          autoFocus
          danger
          fields={[currentPassword]}
          submitLabel="Delete my account for good"
          onCancel={() => setOpen(false)}
          onSubmit={async ({ current_password }) => {
            await deleteAccount(current_password)
            // Leave first: this page would send a signed-out visitor to sign in.
            navigate('/', { replace: true })
            // The server has ended the session; this clears what the browser still holds.
            await logout()
            toast.success('Your account is deleted.')
          }}
        >
          <div className="text-default">
            <p>This cannot be undone.</p>
            <ul className="mt-2 list-disc space-y-1 pl-5">
              <li>Your name, email address, projects, answers and tutor chats are deleted.</li>
              <li>What you wrote in the forum and in messages stays, without your name.</li>
              {account.has_subscription && (
                <li><strong className="text-strong">Your subscription ends at once, with no refund.</strong></li>
              )}
            </ul>
          </div>
        </AccountForm>
      ) : (
        <>
          <p className="mt-2 text-default">Delete your account and everything only you can see.</p>
          <button ref={button} type="button" className={`mt-5 ${dangerClass}`} onClick={() => setOpen(true)}>
            Delete account
          </button>
        </>
      )}
    </Panel>
  )
}

export default function AccountPage() {
  usePageTitle('Account')
  // Always asked again: an address may have been confirmed in another tab.
  const { data: account, isError, refetch } = useQuery({ queryKey: ACCOUNT_KEY, queryFn: fetchAccount, staleTime: 0 })

  return (
    <div className="mx-auto max-w-2xl px-4 py-10 sm:py-12">
      <h1 className={titleClass}>Account</h1>
      {account ? (
        <div className="mt-6 grid gap-5">
          <NamePanel account={account} />
          <EmailPanel account={account} />
          <PasswordPanel account={account} />
          <p className="text-default">
            Payments are on the <Link to="/subscribe" className={linkClass}>Subscription</Link> page.
          </p>
          <DeletePanel account={account} />
        </div>
      ) : isError ? (
        <div role="alert" className="mt-6 text-default">
          <p>We could not load your account.</p>
          <button type="button" onClick={() => void refetch()} className={`mt-4 ${secondaryClass}`}>Try again</button>
        </div>
      ) : (
        <p role="status" className="mt-6 text-muted">Loading…</p>
      )}
    </div>
  )
}

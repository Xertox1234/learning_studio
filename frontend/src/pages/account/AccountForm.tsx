import { useId, useRef, useState, type FormEvent, type InputHTMLAttributes, type ReactNode } from 'react'
import { flushSync } from 'react-dom'
import { CircleAlert } from 'lucide-react'
import { AccountError, type FieldErrors } from '../../services/account'
import { primaryClass } from '../subscribeStyles'
import { dangerClass, secondaryClass } from './accountStyles'

export type Field = {
  name: string
  label: string
  /** What the field holds when the form opens. */
  initial?: string
  note?: string
} & Pick<InputHTMLAttributes<HTMLInputElement>, 'type' | 'autoComplete' | 'required' | 'maxLength'>

type Props = {
  fields: Field[]
  submitLabel: string
  danger?: boolean
  /** Puts the focus in the first field, for a form that a button has just opened. */
  autoFocus?: boolean
  /** Messages found in the browser, before anything is sent. */
  check?: (values: Record<string, string>) => FieldErrors
  /** Throws an AccountError to show its messages beside the fields. */
  onSubmit: (values: Record<string, string>) => Promise<void>
  onCancel?: () => void
  children?: ReactNode
}

function Message({ id, children }: { id?: string; children: ReactNode }) {
  return (
    <p id={id} className="flex items-start gap-2 text-sm text-strong">
      <CircleAlert aria-hidden className="mt-0.5 h-4 w-4 flex-none text-danger" />
      {children}
    </p>
  )
}

/** One of the account page's forms: labelled fields, and the server's refusal beside the field it is about. */
export default function AccountForm({
  fields, submitLabel, danger = false, autoFocus = false, check, onSubmit, onCancel, children,
}: Props) {
  const id = useId()
  const form = useRef<HTMLFormElement>(null)
  const sending = useRef(false)
  const [busy, setBusy] = useState(false)
  const [errors, setErrors] = useState<FieldErrors>({})

  function refuse(found: FieldErrors) {
    // Drawn first, so that the field is read out together with its message.
    flushSync(() => setErrors(found))
    form.current?.querySelector<HTMLInputElement>('[aria-invalid="true"]')?.focus()
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (sending.current) return
    const data = new FormData(event.currentTarget)
    const values = Object.fromEntries(fields.map(({ name }) => [name, String(data.get(name) ?? '')]))
    const found = check?.(values) ?? {}
    if (Object.keys(found).length > 0) return refuse(found)

    sending.current = true
    setBusy(true)
    setErrors({})
    try {
      await onSubmit(values)
    } catch (error) {
      refuse(error instanceof AccountError ? error.errors : { form: 'Something went wrong. Please try again.' })
    } finally {
      sending.current = false
      setBusy(false)
    }
  }

  const known = new Set(fields.map(({ name }) => name))
  const general = Object.entries(errors).filter(([name]) => !known.has(name))

  return (
    <form ref={form} onSubmit={(event) => void submit(event)} className="mt-5 grid gap-5">
      {children}
      {fields.map(({ name, label, initial, note, ...input }, index) => {
        const error = errors[name]
        const describedBy = [note && `${id}-${name}-note`, error && `${id}-${name}-error`].filter(Boolean).join(' ')
        return (
          <div key={name} className="grid gap-2">
            <label htmlFor={`${id}-${name}`} className="text-[15px] font-semibold text-strong">{label}</label>
            <input
              {...input}
              id={`${id}-${name}`}
              name={name}
              defaultValue={initial}
              // The button that had the focus is gone.
              autoFocus={autoFocus && index === 0}
              aria-invalid={error ? true : undefined}
              aria-describedby={describedBy || undefined}
              className={
                'min-h-11 w-full rounded-[10px] border bg-code px-3.5 text-base text-strong focus-visible:outline-2 ' +
                `focus-visible:outline-offset-2 focus-visible:outline-focus ${error ? 'border-danger' : 'border-edge-strong'}`
              }
            />
            {note && <p id={`${id}-${name}-note`} className="text-sm text-muted">{note}</p>}
            {error && <Message id={`${id}-${name}-error`}>{error}</Message>}
          </div>
        )
      })}
      <div role="alert" className="empty:hidden">
        {general.map(([name, text]) => <Message key={name}>{text}</Message>)}
      </div>
      <div className="flex flex-wrap gap-3">
        <button type="submit" aria-busy={busy || undefined} className={danger ? dangerClass : primaryClass}>
          {submitLabel}
        </button>
        {onCancel && (
          // Not while sending: closing the form would not stop the request.
          <button type="button" onClick={() => !sending.current && onCancel()} aria-disabled={busy || undefined} className={secondaryClass}>
            Cancel
          </button>
        )}
      </div>
    </form>
  )
}

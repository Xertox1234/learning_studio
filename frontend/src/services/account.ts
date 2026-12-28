import axios from 'axios'

export type Account = {
  username: string
  first_name: string
  last_name: string
  email: string
  email_confirmed: boolean
  has_subscription: boolean
  can_delete: boolean
}

/** Messages by the field they are about; `form` for one that is about no single field. */
export type FieldErrors = Record<string, string>

/** The server refused a change, or did not answer. */
export class AccountError extends Error {
  constructor(readonly errors: FieldErrors) {
    super(Object.values(errors).join(' '))
  }
}

function fieldErrors(error: unknown): FieldErrors {
  const response = axios.isAxiosError(error) ? error.response : undefined
  if (!response) return { form: 'We could not reach the server. Check your connection and try again.' }
  const data: unknown = response.data
  if (data && typeof data === 'object') {
    if ('errors' in data) return data.errors as FieldErrors
    // Too many tries: this address's allowance, or the sign-in lockout.
    if ('message' in data && typeof data.message === 'string') return { form: data.message }
    // DRF's own shape, from /users/me/: a list of messages for each field.
    const lists = Object.entries(data).filter((entry): entry is [string, string[]] => Array.isArray(entry[1]))
    if (lists.length > 0) return Object.fromEntries(lists.map(([field, messages]) => [field, messages.join(' ')]))
  }
  return { form: 'Something went wrong. Please try again.' }
}

// axios, not utils/api: apiRequest never renews a sign-in for an address under
// /auth/, and these are ordinary requests that need one (contexts/AuthContext).
async function send<T>(method: 'post' | 'patch', url: string, body: object = {}): Promise<T> {
  try {
    return (await axios.request<T>({ method, url, data: body })).data
  } catch (error) {
    throw new AccountError(fieldErrors(error))
  }
}

export async function fetchAccount(): Promise<Account> {
  return (await axios.get<Account>('/auth/account/')).data
}

export function saveName(name: { first_name: string; last_name: string }) {
  return send<{ first_name: string; last_name: string }>('patch', '/users/me/', name)
}

export function requestEmailChange(body: { email: string; current_password: string }) {
  return send<{ sent_to: string }>('post', '/auth/account/email/', body)
}

export function confirmEmailChange(token: string) {
  return send<{ email: string }>('post', '/auth/account/email/confirm/', { token })
}

export function resendConfirmation() {
  return send<{ email_confirmed: boolean }>('post', '/auth/account/email/resend/')
}

export function changePassword(body: { current_password: string; new_password: string }) {
  return send<{ success: true }>('post', '/auth/account/password/', body)
}

export function deleteAccount(currentPassword: string) {
  return send<{ success: true }>('post', '/auth/account/delete/', { current_password: currentPassword })
}

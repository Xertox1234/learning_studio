import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { AxiosError, type AxiosResponse } from 'axios'
import axios from 'axios'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import AccountPage from './AccountPage'
import ConfirmEmailPage from './ConfirmEmailPage'

const auth = vi.hoisted(() => ({
  user: { username: 'ada', email: 'ada@example.com' },
  updateUser: vi.fn(),
  logout: vi.fn(),
}))
vi.mock('../../contexts/AuthContext', () => ({ useAuth: () => auth }))

const account = {
  username: 'ada',
  first_name: 'Ada',
  last_name: 'Byron',
  email: 'ada@example.com',
  email_confirmed: true,
  has_subscription: false,
  can_delete: true,
}
const get = vi.spyOn(axios, 'get')
const request = vi.spyOn(axios, 'request')

const answer = (data: unknown) => request.mockResolvedValueOnce({ data })
const refuse = (status: number, data: unknown) =>
  request.mockRejectedValueOnce(new AxiosError('refused', undefined, undefined, undefined, { status, data } as AxiosResponse))

function open(path = '/account') {
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <MemoryRouter initialEntries={[path]}>
        <Routes>
          <Route path="/" element={<p>home page</p>} />
          <Route path="/account" element={<AccountPage />} />
          <Route path="/account/confirm-email" element={<ConfirmEmailPage />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  )
}
const panel = async (name: string) => within(await screen.findByRole('region', { name }))
const click = (name: string) => userEvent.click(screen.getByRole('button', { name }))

beforeEach(() => {
  get.mockReset().mockResolvedValue({ data: account })
  request.mockReset()
  auth.updateUser.mockReset()
  auth.logout.mockReset().mockResolvedValue({ success: true })
})
afterEach(() => vi.clearAllMocks())

describe('AccountPage', () => {
  it('offers to try again when the account does not load', async () => {
    get.mockRejectedValueOnce(new Error('down'))
    open()
    await userEvent.click(await screen.findByRole('button', { name: 'Try again' }))
    expect(await screen.findByText('Email address')).toBeTruthy()
  })

  it('saves the name', async () => {
    open()
    const name = await panel('Name')
    const first = name.getByLabelText('First name')
    await userEvent.clear(first)
    await userEvent.type(first, 'Augusta')
    answer({ id: 1, first_name: 'Augusta', last_name: 'Byron' })
    await click('Save name')
    expect(await name.findByText('Your name is saved.')).toBeTruthy()
    expect(request).toHaveBeenCalledWith({
      method: 'patch', url: '/users/me/', data: { first_name: 'Augusta', last_name: 'Byron' },
    })
    expect(auth.updateUser).toHaveBeenCalledWith({ first_name: 'Augusta', last_name: 'Byron' })
  })

  it('sends a link to a new address and keeps showing the old one', async () => {
    open()
    const email = await panel('Email address')
    await click('Change email address')
    expect(document.activeElement).toBe(email.getByLabelText('New email address'))
    await userEvent.type(email.getByLabelText('New email address'), 'new@example.com')
    await userEvent.type(email.getByLabelText('Current password'), 'secret')
    answer({ sent_to: 'new@example.com' })
    await click('Send link')
    expect(await email.findByText(/We sent a link to new@example.com/)).toBeTruthy()
    expect(email.getByText('ada@example.com')).toBeTruthy()
    expect(document.activeElement).toBe(email.getByRole('button', { name: 'Change email address' }))
  })

  it('shows a refusal at its field and puts the focus there', async () => {
    open()
    const email = await panel('Email address')
    await click('Change email address')
    await userEvent.type(email.getByLabelText('New email address'), 'new@example.com')
    const password = email.getByLabelText('Current password')
    await userEvent.type(password, 'wrong')
    refuse(400, { errors: { current_password: 'That is not your current password.' } })
    await click('Send link')
    const message = await email.findByText('That is not your current password.')
    expect(password.getAttribute('aria-describedby')).toBe(message.id)
    expect(document.activeElement).toBe(password)
    expect((email.getByLabelText('New email address') as HTMLInputElement).value).toBe('new@example.com')
  })

  it.each([
    [429, { error: 'Locked', message: 'Too many failed sign-in attempts.' }, 'Too many failed sign-in attempts.'],
    [500, '<html>', 'Something went wrong. Please try again.'],
  ])('says what a %s means', async (status, data, text) => {
    open()
    await panel('Name')
    refuse(status, data)
    await click('Save name')
    expect(await screen.findByText(text)).toBeTruthy()
  })

  it('asks for the confirmation email again', async () => {
    get.mockResolvedValue({ data: { ...account, email_confirmed: false } })
    open()
    const email = await panel('Email address')
    answer({ email_confirmed: false })
    await click('Send the link again')
    expect(await email.findByText(/We sent a link to ada@example.com/)).toBeTruthy()
  })

  it('does not send two new passwords that differ', async () => {
    open()
    const password = await panel('Password')
    await click('Change password')
    await userEvent.type(password.getByLabelText('Current password'), 'old')
    await userEvent.type(password.getByLabelText('New password'), 'second-pass-456')
    const repeat = password.getByLabelText('New password again')
    await userEvent.type(repeat, 'second-pass-45')
    await click('Change password')
    expect(password.getByText('The two new passwords are not the same.')).toBeTruthy()
    expect(request).not.toHaveBeenCalled()

    await userEvent.type(repeat, '6')
    answer({ success: true })
    await click('Change password')
    expect(await password.findByText(/Your password is changed/)).toBeTruthy()
    expect(request.mock.calls[0][0].data).toEqual({ current_password: 'old', new_password: 'second-pass-456' })
  })

  it('deletes the account, then leaves and signs out', async () => {
    get.mockResolvedValue({ data: { ...account, has_subscription: true } })
    open()
    const remove = await panel('Delete account')
    await click('Delete account')
    expect(remove.getByText('Your subscription ends at once, with no refund.')).toBeTruthy()
    await userEvent.type(remove.getByLabelText('Current password'), 'secret')
    answer({ success: true })
    await click('Delete my account for good')
    expect(await screen.findByText('home page')).toBeTruthy()
    await waitFor(() => expect(auth.logout).toHaveBeenCalled())
  })

  it('cannot be cancelled once it is sent', async () => {
    open()
    const remove = await panel('Delete account')
    await click('Delete account')
    await userEvent.type(remove.getByLabelText('Current password'), 'secret')
    request.mockReturnValueOnce(new Promise(() => {}))
    await click('Delete my account for good')
    await click('Cancel')
    expect(remove.getByLabelText('Current password')).toBeTruthy()
  })

  it('has no delete button for staff', async () => {
    get.mockResolvedValue({ data: { ...account, can_delete: false } })
    open()
    const remove = await panel('Delete account')
    expect(remove.queryByRole('button')).toBeNull()
  })
})

describe('ConfirmEmailPage', () => {
  it('waits for the button, then changes the address', async () => {
    open('/account/confirm-email?token=a%3Ab')
    expect(request).not.toHaveBeenCalled()
    answer({ email: 'new@example.com' })
    await click('Confirm address')
    expect(await screen.findByText('new@example.com')).toBeTruthy()
    expect(request.mock.calls[0][0].data).toEqual({ token: 'a:b' })
    expect(auth.updateUser).toHaveBeenCalledWith({ email: 'new@example.com' })
  })

  it('says why a link does not work', async () => {
    open('/account/confirm-email?token=old')
    refuse(400, { errors: { form: 'This link does not work.' } })
    await click('Confirm address')
    expect((await screen.findByText('This link does not work.')).getAttribute('role')).toBe('alert')
  })
})

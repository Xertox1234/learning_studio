import { act, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import axios, { AxiosError, type AxiosResponse, type InternalAxiosRequestConfig } from 'axios'
import { toast } from 'react-hot-toast'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import ProtectedRoute from '../components/auth/ProtectedRoute'
import { clearDraftsOnSignOut, refreshAccessToken, wasRenewalRefused } from '../forum/services/authService'
import { AuthProvider, useAuth } from './AuthContext'

vi.mock('react-hot-toast', () => ({ toast: { error: vi.fn() } }))
vi.mock('../forum/services/authService', () => ({
  clearDraftsOnSignOut: vi.fn(),
  refreshAccessToken: vi.fn(),
  skipRenewalPause: vi.fn(),
  wasRenewalRefused: vi.fn(),
}))
vi.mock('../components/step-player/lessonPosition', () => ({
  moveGuestPositionsToAccount: vi.fn(() => Promise.resolve()),
}))

const ada = { user: { id: 1, username: 'ada' } }

// The server, below axios's interceptors, so that they are tested too.
type Answer = { status: number; data?: unknown } | 'offline' | Promise<{ status: number; data?: unknown }>
let answers: Record<string, Answer>
const realAdapter = axios.defaults.adapter

async function server(config: InternalAxiosRequestConfig): Promise<AxiosResponse> {
  const answer = await (answers[config.url ?? ''] ?? 'offline')
  if (answer === 'offline') throw new AxiosError('Network Error', 'ERR_NETWORK', config)
  const response = { data: answer.data ?? {}, status: answer.status, statusText: '', headers: {}, config } as AxiosResponse
  if (answer.status >= 400) throw new AxiosError('refused', 'ERR_BAD_REQUEST', config, {}, response)
  return response
}

function Session() {
  const { user, logout, checkAuth } = useAuth() as {
    user: { username: string } | null
    logout: () => Promise<unknown>
    checkAuth: () => Promise<void>
  }
  return (
    <>
      <p>{user ? `signed in as ${user.username}` : 'signed out'}</p>
      <button onClick={() => logout()}>log out</button>
      <button onClick={() => checkAuth()}>check</button>
    </>
  )
}

let queryClient: QueryClient

// A page a signed-out visitor may stay on, so jsdom is not asked to load /login.
function show() {
  window.history.replaceState(null, '', '/courses')
  render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={['/dashboard']}>
        <AuthProvider>
          <Session />
          <Routes>
            <Route path="/dashboard" element={<ProtectedRoute>the dashboard</ProtectedRoute>} />
            <Route path="/login" element={<p>the login page</p>} />
          </Routes>
        </AuthProvider>
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

const press = (name: string) => userEvent.click(screen.getByRole('button', { name }))

beforeEach(() => {
  answers = { '/auth/user/': { status: 200, data: ada }, '/auth/logout/': { status: 200 } }
  axios.defaults.adapter = server
  queryClient = new QueryClient()
  queryClient.setQueryData(['secret'], 'of ada')
  vi.mocked(toast.error).mockClear()
  vi.mocked(clearDraftsOnSignOut).mockClear()
  // As after 15 minutes: the access cookie has expired and the refresh decides.
  vi.mocked(refreshAccessToken).mockReset().mockResolvedValue(false)
  vi.mocked(wasRenewalRefused).mockReset().mockReturnValue(true)
  vi.spyOn(console, 'error').mockImplementation(() => {})
})

afterEach(() => {
  axios.defaults.adapter = realAdapter
  vi.restoreAllMocks()
})

describe('logging out', () => {
  it('signs out and forgets what was fetched for the user', async () => {
    show()
    await screen.findByText('signed in as ada')
    await press('log out')
    await screen.findByText('signed out')
    expect(queryClient.getQueryData(['secret'])).toBeUndefined()
    expect(clearDraftsOnSignOut).toHaveBeenCalled()
    expect(toast.error).not.toHaveBeenCalled()
  })

  it.each([
    ['the server cannot be reached', 'offline' as const, true],
    ['the server has a fault', { status: 500 }, true],
    ['the server refuses the request', { status: 403 }, true],
    ['the access cookie has expired and cannot be renewed just now', { status: 401 }, false],
  ])('says so and stays signed in when %s', async (_name, answer, refused) => {
    vi.mocked(wasRenewalRefused).mockReturnValue(refused)
    show()
    await screen.findByText('signed in as ada')
    answers['/auth/logout/'] = answer
    await press('log out')
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith(expect.stringContaining('Logging out failed')))
    expect(screen.getByText('signed in as ada')).toBeTruthy()
    expect(queryClient.getQueryData(['secret'])).toBe('of ada')
    expect(clearDraftsOnSignOut).not.toHaveBeenCalled()
  })

  it('signs out when the server says there is no session left', async () => {
    show()
    await screen.findByText('signed in as ada')
    answers['/auth/logout/'] = { status: 401 }
    await press('log out')
    await screen.findByText('signed out')
    expect(queryClient.getQueryData(['secret'])).toBeUndefined()
    expect(toast.error).not.toHaveBeenCalled()
  })

  it('is not undone by an older "who am I" answer', async () => {
    show()
    await screen.findByText('signed in as ada')
    let answer: (value: { status: number; data: unknown }) => void = () => {}
    answers['/auth/user/'] = new Promise((resolve) => (answer = resolve))
    await press('check')
    await press('log out')
    await screen.findByText('signed out')
    await act(async () => answer({ status: 200, data: ada }))
    expect(screen.getByText('signed out')).toBeTruthy()
  })
})

describe('checking who is signed in', () => {
  it('sends a signed-out visitor to the login page', async () => {
    answers['/auth/user/'] = { status: 401 }
    show()
    expect(await screen.findByText('the login page')).toBeTruthy()
  })

  it.each([
    ['the server cannot be reached', 'offline' as const],
    ['the server has a fault', { status: 500 }],
    ['the session cannot be renewed just now', { status: 401 }],
  ])('offers to try again, instead of the login page, when %s', async (_name, answer) => {
    vi.mocked(wasRenewalRefused).mockReturnValue(false)
    answers['/auth/user/'] = answer
    show()
    expect((await screen.findByRole('alert')).textContent).toContain('could not check whether you are signed in')
    expect(screen.queryByText('the login page')).toBeNull()
    expect(screen.getByRole('link', { name: 'Log in again' }).getAttribute('href')).toBe('/login')

    // Failing again is announced again, and the button keeps the focus.
    let fail: (value: { status: number }) => void = () => {}
    answers['/auth/user/'] = new Promise((resolve) => (fail = resolve))
    await press('Try again')
    expect(screen.getByRole('alert').textContent).toContain('Checking')
    await act(async () => fail({ status: 500 }))
    expect(screen.getByRole('alert').textContent).toContain('could not check')
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Try again' }))

    answers['/auth/user/'] = { status: 200, data: ada }
    await press('Try again')
    expect(await screen.findByText('the dashboard')).toBeTruthy()
  })

  it('keeps a known user through a fault, and signs them out on a real 401', async () => {
    show()
    await screen.findByText('signed in as ada')
    answers['/auth/user/'] = { status: 500 }
    await press('check')
    expect(screen.getByText('signed in as ada')).toBeTruthy()
    expect(screen.getByText('the dashboard')).toBeTruthy()

    answers['/auth/user/'] = { status: 401 }
    await press('check')
    expect(await screen.findByText('the login page')).toBeTruthy()
    expect(queryClient.getQueryData(['secret'])).toBeUndefined()
  })

  it('forgets what was fetched when someone else turns out to be signed in', async () => {
    show()
    await screen.findByText('signed in as ada')
    await press('check')
    expect(queryClient.getQueryData(['secret'])).toBe('of ada')

    answers['/auth/user/'] = { status: 200, data: { user: { id: 2, username: 'bob' } } }
    await press('check')
    await screen.findByText('signed in as bob')
    expect(queryClient.getQueryData(['secret'])).toBeUndefined()
  })
})

describe('signing in', () => {
  it('explains a wrong password, and asks the server only once', async () => {
    let asked = 0
    answers['/auth/user/'] = { status: 401 }
    Object.defineProperty(answers, '/auth/login/', {
      get: () => {
        asked += 1
        return { status: 401, data: { detail: 'No active account found with the given credentials' } }
      },
    })
    vi.mocked(refreshAccessToken).mockResolvedValue(true)
    const results: { error?: string }[] = []
    function SignIn() {
      const { login } = useAuth() as { login: (email: string, password: string) => Promise<{ error?: string }> }
      return <button onClick={async () => results.push(await login('ada', 'wrong'))}>sign in</button>
    }
    window.history.replaceState(null, '', '/login')
    render(
      <QueryClientProvider client={queryClient}>
        <AuthProvider>
          <SignIn />
        </AuthProvider>
      </QueryClientProvider>,
    )
    await press('sign in')
    await waitFor(() => expect(results).toHaveLength(1))
    expect(results[0].error).toMatch(/do not match/)
    expect(asked).toBe(1)
  })
})

describe('a sign-in that ended elsewhere', () => {
  it('lets a public page load as for a guest', async () => {
    let asked = 0
    Object.defineProperty(answers, '/courses/', {
      get: () => {
        asked += 1
        return asked === 1 ? { status: 401 } : { status: 200, data: ['html'] }
      },
    })
    vi.mocked(refreshAccessToken).mockResolvedValue(false)
    vi.mocked(wasRenewalRefused).mockReturnValue(true)
    window.history.replaceState(null, '', '/courses')
    expect((await axios.get('/courses/')).data).toEqual(['html'])
    expect(asked).toBe(2)
  })
})

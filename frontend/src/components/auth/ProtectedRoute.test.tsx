import { lazy, Suspense, useEffect, useState, useSyncExternalStore, type ReactNode } from 'react'
import { act, cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Link, MemoryRouter, Outlet, Route, Routes } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'
import ProtectedRoute from './ProtectedRoute'

// Stands in for AuthProvider: the route is redrawn when who is signed in changes.
let retryWorks = true
let retryFindsSignedOut = false
const checkAuth = async () => {
  await Promise.resolve()
  if (retryFindsSignedOut) return change({ isAuthenticated: false, authCheckFailed: false })
  if (retryWorks) change({ isAuthenticated: true, authCheckFailed: false })
}
const signedOut = { isAuthenticated: false, loading: false, authCheckFailed: false, checkAuth }
type Auth = typeof signedOut
let auth = signedOut
const redraws = new Set<() => void>()
const subscribe = (redraw: () => void) => {
  redraws.add(redraw)
  return () => redraws.delete(redraw)
}
function change(next: Partial<Auth>) {
  auth = { ...auth, ...next }
  redraws.forEach((redraw) => redraw())
}
vi.mock('../../contexts/AuthContext', () => ({ useAuth: () => useSyncExternalStore(subscribe, () => auth) }))

const failed = { authCheckFailed: true }
const signedIn = { isAuthenticated: true }

/** A full-screen page: its <main> is its own. */
function show(page: ReactNode, start: Partial<Auth> = failed) {
  change(start)
  render(
    <MemoryRouter>
      <ProtectedRoute>{page}</ProtectedRoute>
    </MemoryRouter>,
  )
}

/** Like CourseWelcomePage: another <main> takes the place of the loading one. */
let arrive: () => void
function LoadingPage() {
  const [ready, setReady] = useState(false)
  useEffect(() => {
    arrive = () => setReady(true)
  }, [])
  return ready ? <main key="ready">the page</main> : <main key="loading">loading</main>
}

/** A page whose code is still on its way. */
function lazyPage(page: ReactNode) {
  let load: () => void = () => {}
  const Page = lazy(
    () => new Promise<{ default: () => ReactNode }>((resolve) => (load = () => resolve({ default: () => page }))),
  )
  return { Page, load: () => act(async () => load()) }
}

const tryAgain = () => userEvent.click(screen.getByRole('button', { name: 'Try again' }))
const main = () => screen.getByRole('main')

afterEach(() => {
  retryWorks = true
  retryFindsSignedOut = false
  // Ends a watch for the login page, which outlives the guard until the visitor does something.
  document.body.dispatchEvent(new Event('pointerdown', { bubbles: true }))
  cleanup()
  auth = signedOut
})

describe('focus after "Try again"', () => {
  it('goes to the main content of the page that opens', async () => {
    show(<main>the page</main>)
    await tryAgain()
    expect(main().textContent).toBe('the page')
    expect(document.activeElement).toBe(main())
  })

  it('stays on the button when the check fails again, and moves when a later one works', async () => {
    retryWorks = false
    show(<main>the page</main>)
    await tryAgain()
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Try again' }))
    retryWorks = true
    await tryAgain()
    expect(main().textContent).toBe('the page')
    expect(document.activeElement).toBe(main())
  })

  it('follows the main content when the page replaces it once its data arrives', async () => {
    show(<LoadingPage />)
    await tryAgain()
    expect(document.activeElement).toBe(main())
    // A modifier on its own, such as Control to silence a screen reader, changes nothing.
    await userEvent.keyboard('{Control}')
    await act(async () => arrive())
    expect(main().textContent).toBe('the page')
    expect(document.activeElement).toBe(main())
  })

  it('is not moved again once the visitor has done something', async () => {
    show(<LoadingPage />)
    await tryAgain()
    await userEvent.keyboard('{ArrowDown}')
    await act(async () => arrive())
    expect(main().textContent).toBe('the page')
    expect(document.activeElement).toBe(document.body)
  })

  it('is left where the page itself put it', async () => {
    function OwnFocus() {
      return (
        <main>
          <h1 tabIndex={-1} ref={(heading) => heading?.focus()}>
            Its heading
          </h1>
        </main>
      )
    }
    show(<OwnFocus />)
    await tryAgain()
    expect(document.activeElement).toBe(screen.getByRole('heading', { name: 'Its heading' }))
  })

  it('goes to the main content of a page whose code is still loading', async () => {
    const { Page, load } = lazyPage(<main>the lazy page</main>)
    show(
      <Suspense fallback={<p>loading the code</p>}>
        <Page />
      </Suspense>,
    )
    await tryAgain()
    expect(screen.getByText('loading the code')).toBeTruthy()
    await load()
    expect(main().textContent).toBe('the lazy page')
    expect(document.activeElement).toBe(main())
  })

  // The forum: the site layout's <main> and the Suspense are both outside the guard.
  it("goes to the site layout's main content, around a page whose code is still loading", async () => {
    const { Page, load } = lazyPage('the lazy page')
    change(failed)
    render(
      <MemoryRouter>
        <main tabIndex={-1}>
          <Suspense fallback={<p>loading the code</p>}>
            <ProtectedRoute insideLayout>
              <Page />
            </ProtectedRoute>
          </Suspense>
        </main>
      </MemoryRouter>,
    )
    await tryAgain()
    await load()
    expect(screen.getByText('the lazy page')).toBeTruthy()
    expect(document.activeElement).toBe(main())
  })
})

describe('a signed-out visitor', () => {
  const site = (Login: () => ReactNode) => (
    <MemoryRouter initialEntries={['/page']}>
      <Suspense fallback={<p>loading the code</p>}>
        <Routes>
          <Route path="/page" element={<ProtectedRoute><main>the page</main></ProtectedRoute>} />
          <Route path="/login" element={<Login />} />
        </Routes>
      </Suspense>
    </MemoryRouter>
  )

  it('found by "Try again" lands on the main content of the login page', async () => {
    retryFindsSignedOut = true
    const { Page, load } = lazyPage(<main>the login page</main>)
    change(failed)
    render(site(() => <Page />))
    await tryAgain()
    await load()
    expect(main().textContent).toBe('the login page')
    expect(document.activeElement).toBe(main())
  })

  it('sent to the login page on an ordinary load keeps focus where it was', () => {
    change({})
    render(site(() => <main>the login page</main>))
    expect(main().textContent).toBe('the login page')
    expect(document.activeElement).toBe(document.body)
  })
})

it('says that it is loading', () => {
  show(<main>the page</main>, { loading: true })
  expect(screen.getByRole('status', { name: 'Loading' })).toBeTruthy()
})

describe('focus without "Try again"', () => {
  it('is left alone on an ordinary page load', async () => {
    show(<LoadingPage />, { loading: true })
    act(() => change({ loading: false, isAuthenticated: true }))
    expect(main().textContent).toBe('loading')
    expect(document.activeElement).toBe(document.body)
    await act(async () => arrive())
    expect(document.activeElement).toBe(document.body)
  })

  it('is left alone on the next page, also when an earlier one was opened by "Try again"', async () => {
    const pages = (
      <Routes>
        <Route
          element={
            <ProtectedRoute>
              <Outlet />
            </ProtectedRoute>
          }
        >
          <Route path="/" element={<main key="one"><Link to="/two">to two</Link></main>} />
          <Route path="/two" element={<main key="two">page two</main>} />
        </Route>
      </Routes>
    )
    change(failed)
    render(<MemoryRouter>{pages}</MemoryRouter>)
    await tryAgain()
    expect(document.activeElement).toBe(main())
    // By script, so that neither a key nor the pointer has ended the watch.
    act(() => screen.getByRole('link', { name: 'to two' }).click())
    expect(main().textContent).toBe('page two')
    expect(document.activeElement).toBe(document.body)
  })

  it('is left alone when a signed-in visitor opens the page', () => {
    show(<main>the page</main>, signedIn)
    expect(main().textContent).toBe('the page')
    expect(document.activeElement).toBe(document.body)
  })
})

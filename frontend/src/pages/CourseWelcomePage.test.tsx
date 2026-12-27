import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter, Navigate, Route, Routes, useLocation, useNavigate } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import CourseWelcomePage, { LEAVE_LIMIT_MS, START_DELAY_MS } from './CourseWelcomePage'
import { welcomeCopy as copy } from '../components/welcome/welcomeCopy'
import { api } from '../utils/api'

vi.mock('../utils/api', () => ({ api: { get: vi.fn(), post: vi.fn() } }))

const ok = (data: unknown) => ({ data, status: 200, statusText: 'OK' })

const LESSON = '/courses/html/lessons/first'
const course = {
  title: 'HTML',
  welcome: [{ title: 'Hello' }, { title: 'Contents', chapters: true }, { title: 'People' }],
  welcome_due: true,
  chapters: [{ title: 'Text' }, { title: 'Lists' }],
  lessons: [
    { slug: 'first', lesson_number: 1 },
    { slug: 'second', lesson_number: 2 },
  ],
}

/** Any other page: says where it is and with what state, and can go back. */
function Elsewhere() {
  const { pathname, state } = useLocation()
  const navigate = useNavigate()
  return (
    <>
      <p data-testid="address">{pathname}</p>
      <p data-testid="state">{JSON.stringify(state)}</p>
      <button onClick={() => navigate(-1)}>go back</button>
    </>
  )
}

/** Stands outside the page, like the browser's own back button. */
function BrowserBack() {
  const navigate = useNavigate()
  return <button onClick={() => navigate(-1)}>browser back</button>
}

function open(over: Partial<typeof course> = {}) {
  vi.mocked(api.get).mockResolvedValue(ok({ ...course, ...over }))
  show()
}

/** Reached from another page, or, given only its own address, by a full page load. */
function show(entries = ['/before', '/courses/html/welcome']) {
  render(
    <MemoryRouter initialEntries={entries}>
      <BrowserBack />
      <Routes>
        <Route path="/courses/:courseSlug/welcome" element={<CourseWelcomePage />} />
        <Route path="/lesson" element={<Navigate to="/courses/html/welcome" replace />} />
        <Route path="*" element={<Elsewhere />} />
      </Routes>
    </MemoryRouter>,
  )
}

const button = (name: string) => screen.getByRole('button', { name })
const press = (name: string) => fireEvent.click(button(name))
const heading = (name: string) => screen.getByRole('heading', { level: 1, name })
const address = async () => (await screen.findByTestId('address')).textContent
/** Longer than the last screen's button waits after Next. */
const pause = () => vi.advanceTimersByTime(START_DELAY_MS)
const state = () => JSON.parse(screen.getByTestId('state').textContent || 'null')

beforeEach(() => {
  // Only the page's clock: the timers testing-library waits with stay real.
  vi.useFakeTimers({ toFake: ['performance'] })
  vi.mocked(api.post).mockResolvedValue(ok({}))
})

afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
  vi.mocked(api.get).mockReset()
  vi.mocked(api.post).mockReset()
})

describe('CourseWelcomePage', () => {
  it('walks forward and back through the screens', async () => {
    open()
    await screen.findByRole('heading', { level: 1, name: 'Hello' })
    expect(vi.mocked(api.get).mock.calls).toEqual([['/learning/courses/html/']])
    expect(screen.getByRole('img', { name: copy.step(1, 3) })).toBeTruthy()
    expect(screen.queryByRole('button', { name: copy.back })).toBeNull()

    press(copy.next)
    expect(document.activeElement).toBe(heading('Contents'))
    expect(screen.getByRole('img', { name: copy.step(2, 3) })).toBeTruthy()
    expect(screen.getAllByRole('listitem')).toHaveLength(2)

    press(copy.next)
    expect(document.activeElement).toBe(heading('People'))
    expect(button(copy.start(1))).toBeTruthy()
    expect(screen.queryByRole('button', { name: copy.next })).toBeNull()

    press(copy.back)
    press(copy.back)
    expect(document.activeElement).toBe(heading('Hello'))
    expect(screen.queryByRole('button', { name: copy.back })).toBeNull()
    expect(api.post).not.toHaveBeenCalled()
  })

  it.each([
    ['another page', ['/before', '/courses/html/welcome']],
    ['a lesson that sends the learner on', ['/lesson']],
  ])('starts at its heading when reached from %s', async (_name, entries) => {
    vi.mocked(api.get).mockResolvedValue(ok(course))
    show(entries)
    const first = await screen.findByRole('heading', { level: 1, name: 'Hello' })
    // The focus moves in an effect, which can run just after the heading appears.
    await waitFor(() => expect(document.activeElement).toBe(first))
  })

  it('leaves focus alone on a full page load', async () => {
    vi.mocked(api.get).mockResolvedValue(ok(course))
    show(['/courses/html/welcome'])
    await screen.findByRole('heading', { level: 1, name: 'Hello' })
    expect(document.activeElement).toBe(document.body)
  })

  it('names the first lesson by its own number', async () => {
    open({ welcome: [{ title: 'Hello' }, { title: 'Bye' }], lessons: [{ slug: 'second', lesson_number: 2 }] })
    await screen.findByRole('button', { name: copy.skip(2) })
    press(copy.next)
    expect(button(copy.start(2))).toBeTruthy()
  })

  it.each([
    ['Skip', () => press(copy.skip(1))],
    [
      'Start',
      () => {
        press(copy.next)
        press(copy.next)
        pause()
        press(copy.start(1))
      },
    ],
  ])('%s records the welcome, then opens the first lesson in its place', async (_name, leave) => {
    open()
    await screen.findByRole('heading', { level: 1, name: 'Hello' })
    leave()
    expect(await address()).toBe(LESSON)
    expect(vi.mocked(api.post).mock.calls).toEqual([['/learning/courses/html/enroll/', { welcomed: true }]])
    expect(state()).toEqual({ fromWelcome: true })

    press('go back')
    expect(await address()).toBe('/before')
  })

  it('opens the lesson even when the welcome could not be recorded', async () => {
    const logged = vi.spyOn(console, 'error').mockImplementation(() => {})
    vi.mocked(api.post).mockRejectedValue(new Error('Network Error'))
    open()
    fireEvent.click(await screen.findByRole('button', { name: copy.skip(1) }))
    expect(await address()).toBe(LESSON)
    expect(state()).toEqual({ fromWelcome: true })
    expect(logged).toHaveBeenCalledTimes(1)
  })

  it('leaves once, however often the button is pressed', async () => {
    let saved = () => {}
    vi.mocked(api.post).mockReturnValue(new Promise((resolve) => (saved = () => resolve(ok({})))))
    open()
    await screen.findByRole('heading', { level: 1, name: 'Hello' })
    press(copy.skip(1))
    press(copy.opening(1))
    expect(api.post).toHaveBeenCalledTimes(1)
    await act(async () => saved())
    expect(await address()).toBe(LESSON)
  })

  it.each([
    ['Skip', course.welcome, copy.skip(1)],
    ['Start', [{ title: 'Hello' }], copy.start(1)],
  ])('says the lesson is opening once %s is pressed', async (_name, welcome, name) => {
    vi.mocked(api.post).mockReturnValue(new Promise(() => {}))
    open({ welcome })
    const heading = await screen.findByRole('heading', { level: 1, name: 'Hello' })
    // The page moves focus here in an effect, which can run just after the
    // heading appears, and would then take it from the button below.
    await waitFor(() => expect(document.activeElement).toBe(heading))
    const pressed = button(name)
    const status = screen.getByRole('status')
    expect(status.textContent).toBe('')

    pressed.focus()
    fireEvent.click(pressed)
    expect(pressed.textContent).toBe(copy.opening(1))
    expect(status.textContent).toBe(copy.opening(1))
    expect(document.activeElement).toBe(pressed)
  })

  it.each([
    ['is recorded', 0],
    ['fails', 1],
  ])('opens the lesson at the time limit, and stays there when the welcome %s later', async (_name, failures) => {
    const logged = vi.spyOn(console, 'error').mockImplementation(() => {})
    let answer = () => {}
    vi.mocked(api.post).mockReturnValue(
      new Promise((resolve, reject) => {
        answer = () => (failures ? reject(new Error('Network Error')) : resolve(ok({})))
      }),
    )
    open()
    await screen.findByRole('heading', { level: 1, name: 'Hello' })
    vi.useFakeTimers({ toFake: ['performance', 'setTimeout'] })
    press(copy.skip(1))
    await act(async () => void vi.advanceTimersByTime(LEAVE_LIMIT_MS - 1))
    expect(heading('Hello')).toBeTruthy()
    await act(async () => void vi.advanceTimersByTime(1))
    expect(screen.getByTestId('address').textContent).toBe(LESSON)
    expect(state()).toEqual({ fromWelcome: true })

    press('go back')
    expect(screen.getByTestId('address').textContent).toBe('/before')
    await act(async () => answer())
    expect(screen.getByTestId('address').textContent).toBe('/before')
    expect(api.post).toHaveBeenCalledTimes(1)
    expect(logged).toHaveBeenCalledTimes(failures)
  })

  it('stays on its screen once the learner is leaving', async () => {
    vi.mocked(api.post).mockReturnValue(new Promise(() => {}))
    open()
    await screen.findByRole('heading', { level: 1, name: 'Hello' })
    press(copy.next)
    expect(button(copy.back).getAttribute('aria-disabled')).toBe('false')
    press(copy.skip(1))
    press(copy.next)
    expect(heading('Contents')).toBeTruthy()
    press(copy.back)
    expect(heading('Contents')).toBeTruthy()
    for (const name of [copy.next, copy.back]) expect(button(name).getAttribute('aria-disabled')).toBe('true')
  })

  it('shows the last screen to a learner who presses Next twice', async () => {
    open()
    await screen.findByRole('heading', { level: 1, name: 'Hello' })
    press(copy.next)
    press(copy.next)
    vi.advanceTimersByTime(START_DELAY_MS - 1)
    press(copy.start(1))
    expect(heading('People')).toBeTruthy()
    expect(api.post).not.toHaveBeenCalled()

    vi.advanceTimersByTime(1)
    press(copy.start(1))
    expect(await address()).toBe(LESSON)
    expect(api.post).toHaveBeenCalledTimes(1)
  })

  it('takes a held Enter as one press', async () => {
    open()
    await screen.findByRole('heading', { level: 1, name: 'Hello' })
    // fireEvent answers false when the key's own action, the click, was stopped.
    expect(fireEvent.keyDown(button(copy.next), { key: 'Enter' })).toBe(true)
    expect(fireEvent.keyDown(button(copy.next), { key: 'Enter', repeat: true })).toBe(false)
    expect(fireEvent.keyDown(button(copy.next), { key: 'Tab', repeat: true })).toBe(true)
  })

  it('starts at once from a welcome of one screen', async () => {
    open({ welcome: [{ title: 'Hello' }] })
    fireEvent.click(await screen.findByRole('button', { name: copy.start(1) }))
    expect(await address()).toBe(LESSON)
  })

  it('leaves a learner alone who has gone back while the welcome was being recorded', async () => {
    let saved = () => {}
    vi.mocked(api.post).mockReturnValue(new Promise((resolve) => (saved = () => resolve(ok({})))))
    open()
    fireEvent.click(await screen.findByRole('button', { name: copy.skip(1) }))
    press('browser back')
    expect(await address()).toBe('/before')
    await act(async () => saved())
    expect(await address()).toBe('/before')
  })

  it('opens again for a learner who is not due it', async () => {
    open({ welcome_due: false })
    expect(await screen.findByRole('heading', { level: 1, name: 'Hello' })).toBeTruthy()
  })

  it.each([
    ['no welcome', { welcome: [] }],
    ['no lessons', { lessons: [] }],
  ])('goes to the course page when the course has %s', async (_name, over) => {
    open(over)
    expect(await address()).toBe('/courses/html')
    press('go back')
    expect(await address()).toBe('/before')
  })

  it.each([
    ['is not found', { response: { status: 404 } }, copy.notFound],
    ['cannot be loaded', new Error('Network Error'), copy.error],
  ])('says so, with a way on, when the course %s', async (_name, failure, message) => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    vi.mocked(api.get).mockRejectedValue(failure)
    show()
    expect((await screen.findByRole('alert')).textContent).toBe(message)
    expect(heading(copy.errorTitle)).toBeTruthy()
    // The title is set in an effect, which can run just after the text appears.
    await waitFor(() => expect(document.title).toContain(copy.errorTitle))
    expect(screen.getByRole('link', { name: copy.browse }).getAttribute('href')).toBe('/courses')
  })
})

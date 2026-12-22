import { act, fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes, useLocation, useNavigate } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import CourseWelcomePage from './CourseWelcomePage'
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

function open(over: Partial<typeof course> = {}) {
  vi.mocked(api.get).mockResolvedValue(ok({ ...course, ...over }))
  show()
}

function show() {
  render(
    <MemoryRouter initialEntries={['/before', '/courses/html/welcome']}>
      <Routes>
        <Route path="/courses/:courseSlug/welcome" element={<CourseWelcomePage />} />
        <Route path="*" element={<Elsewhere />} />
      </Routes>
    </MemoryRouter>,
  )
}

const button = (name: string) => screen.getByRole('button', { name })
const press = (name: string) => fireEvent.click(button(name))
const heading = (name: string) => screen.getByRole('heading', { level: 1, name })
const address = async () => (await screen.findByTestId('address')).textContent
const state = () => JSON.parse(screen.getByTestId('state').textContent || 'null')

beforeEach(() => {
  vi.mocked(api.post).mockResolvedValue(ok({}))
})

afterEach(() => {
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
    press(copy.skip(1))
    expect(api.post).toHaveBeenCalledTimes(1)
    await act(async () => saved())
    expect(await address()).toBe(LESSON)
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
    expect(screen.getByRole('link', { name: copy.browse }).getAttribute('href')).toBe('/courses')
  })
})

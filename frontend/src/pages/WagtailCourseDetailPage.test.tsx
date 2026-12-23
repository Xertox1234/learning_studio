import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import WagtailCourseDetailPage from './WagtailCourseDetailPage'
import { welcomeCopy } from '../components/welcome/welcomeCopy'

const { get, post } = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn() }))
const auth = vi.hoisted(() => ({ user: { can_use_ai: true }, isAuthenticated: true }))
vi.mock('../utils/api', () => ({ api: { get, post } }))
vi.mock('../contexts/AuthContext', () => ({ useAuth: () => auth }))

type Lesson = { slug: string; title: string; lesson_number: number; completed: boolean }

function serve(
  lessons: Lesson[],
  nextLesson: string | null,
  exercises: unknown[] = [],
  { enrolled = true, ...over }: { enrolled?: boolean; instructor?: { name: string }; welcome?: unknown[]; welcome_due?: boolean } = {},
) {
  const course = {
    id: 1, title: 'A course', slug: 'a', short_description: 'Short', lesson_count: lessons.length,
    difficulty_level: 'easy', categories: [], skill_level: null, instructor: null,
    is_free: true, price: null, lessons, chapters: [], next_lesson: nextLesson,
    welcome: [], welcome_due: false, ...over,
  }
  get.mockImplementation(async (url: string) => {
    if (url === '/learning/courses/a/') return { data: course }
    if (url === '/learning/courses/a/exercises/') return { data: { exercises } }
    if (url === '/learning/courses/a/enrollment-status/') {
      return { data: enrolled ? { enrolled, enrollment: { progress_percentage: 0 } } : { enrolled, enrollment: null } }
    }
    return { data: {} }
  })
}

function show() {
  render(
    <MemoryRouter initialEntries={['/courses/a']}>
      <Routes>
        <Route path="/courses/:courseSlug" element={<WagtailCourseDetailPage />} />
        <Route path="/courses/a/welcome" element={<p>the welcome</p>} />
      </Routes>
    </MemoryRouter>,
  )
}

const lesson = (slug: string, n: number, completed: boolean): Lesson => ({
  slug, title: `Lesson ${n}`, lesson_number: n, completed,
})

describe('main button for an enrolled learner', () => {
  beforeEach(() => {
    get.mockReset()
  })

  it('reads Start course with no progress', async () => {
    serve([lesson('one', 1, false), lesson('two', 2, false)], 'one')
    show()
    const button = await screen.findByRole('link', { name: 'Start course' })
    expect(button.getAttribute('href')).toBe('/courses/a/lessons/one')
  })

  it('reads Continue and links to the next lesson mid-course', async () => {
    serve([lesson('one', 1, true), lesson('two', 2, false)], 'two')
    show()
    const button = await screen.findByRole('link', { name: 'Continue' })
    expect(button.getAttribute('href')).toBe('/courses/a/lessons/two')
  })

  it('reads Review course and links to the first lesson when every lesson is done', async () => {
    serve([lesson('one', 1, true), lesson('two', 2, true)], null)
    show()
    const button = await screen.findByRole('link', { name: 'Review course' })
    expect(button.getAttribute('href')).toBe('/courses/a/lessons/one')
  })

  it('keeps the exercise target when the course has no lessons', async () => {
    serve([], null, [{ id: 9, slug: 'ex', title: 'Ex', type: 'standard' }])
    show()
    const button = await screen.findByRole('link', { name: 'Start Course' })
    expect(button.getAttribute('href')).toBe('/exercises/ex')
  })
})

describe('the welcome', () => {
  const welcome = [{ title: 'Hello' }]
  const lessons = [lesson('one', 1, false)]
  const alert = vi.fn()

  beforeEach(() => {
    get.mockReset()
    alert.mockReset()
    post.mockReset().mockResolvedValue({ data: { message: 'You are in.' } })
    vi.stubGlobal('alert', alert)
  })

  afterEach(() => {
    vi.unstubAllGlobals()
    auth.isAuthenticated = true
  })

  const enrol = async () => fireEvent.click(await screen.findByRole('button', { name: 'Enroll Now' }))

  it('follows enrolling, in place of the alert, for a learner who is due it', async () => {
    serve(lessons, 'one', [], { enrolled: false, welcome, welcome_due: true })
    show()
    await enrol()
    expect(await screen.findByText('the welcome')).toBeTruthy()
    expect(post.mock.calls).toEqual([['/learning/courses/a/enroll/']])
    expect(alert).not.toHaveBeenCalled()
  })

  it.each([
    ['the course has no welcome', lessons, {}],
    ['the learner is not due it', lessons, { welcome }],
    // The welcome leads to a first lesson, so without one it would only lead back here.
    ['the course has no lessons', [], { welcome, welcome_due: true }],
  ])('does not follow enrolling when %s', async (_name, itsLessons, over) => {
    serve(itsLessons, itsLessons[0]?.slug ?? null, [], { enrolled: false, ...over })
    show()
    await enrol()
    await waitFor(() => expect(alert).toHaveBeenCalledWith('You are in.'))
    expect(screen.queryByText('the welcome')).toBeNull()
  })

  it('is where Start course leads when it is due', async () => {
    serve(lessons, 'one', [], { welcome, welcome_due: true })
    show()
    const button = await screen.findByRole('link', { name: 'Start course' })
    expect(button.getAttribute('href')).toBe('/courses/a/welcome')
  })

  it.each([true, false])('can be opened again by a signed-in learner (enrolled: %s)', async (enrolled) => {
    serve(lessons, 'one', [], { enrolled, welcome })
    show()
    const link = await screen.findByRole('link', { name: welcomeCopy.howItWorks })
    expect(link.getAttribute('href')).toBe('/courses/a/welcome')
  })

  it.each([
    ['a visitor', false, lessons, welcome],
    ['a course without a welcome', true, lessons, []],
    ['a course without lessons', true, [], welcome],
  ])('has no link for %s', async (_name, signedIn, itsLessons, itsWelcome) => {
    auth.isAuthenticated = signedIn
    serve(itsLessons, null, [], { welcome: itsWelcome })
    show()
    await screen.findByRole('heading', { level: 1, name: 'A course' })
    expect(screen.queryByRole('link', { name: welcomeCopy.howItWorks })).toBeNull()
  })
})

describe('the tabs', () => {
  const tab = (name: string) => screen.getByRole('tab', { name })

  function expectOpen(name: string, heading: string) {
    for (const one of screen.getAllByRole('tab')) {
      const open = one === tab(name)
      expect(one.getAttribute('aria-selected')).toBe(String(open))
      expect(one.tabIndex).toBe(open ? 0 : -1)
    }
    const panel = screen.getByRole('tabpanel', { name })
    expect(tab(name).getAttribute('aria-controls')).toBe(panel.id)
    expect(within(panel).getByRole('heading', { level: 2, name: heading })).toBeTruthy()
  }

  beforeEach(async () => {
    get.mockReset()
    serve([lesson('one', 1, false)], 'one', [], { instructor: { name: 'Ada' } })
    show()
    await screen.findByRole('tablist', { name: 'A course' })
  })

  it('say which one is open, and open on a click', async () => {
    expect(screen.getAllByRole('tab').map((one) => one.textContent)).toEqual(['Overview', 'Curriculum', 'Instructor'])
    expectOpen('Overview', 'About This Course')
    await userEvent.click(tab('Curriculum'))
    expectOpen('Curriculum', 'Course Curriculum')
  })

  it('move with the arrow keys, Home and End, and wrap round', async () => {
    tab('Overview').focus()
    for (const [key, name, heading] of [
      ['{ArrowRight}', 'Curriculum', 'Course Curriculum'],
      ['{ArrowRight}', 'Instructor', 'Meet Your Instructor'],
      ['{ArrowRight}', 'Overview', 'About This Course'],
      ['{ArrowLeft}', 'Instructor', 'Meet Your Instructor'],
      ['{ArrowLeft}', 'Curriculum', 'Course Curriculum'],
      ['{Home}', 'Overview', 'About This Course'],
      ['{End}', 'Instructor', 'Meet Your Instructor'],
    ]) {
      await userEvent.keyboard(key)
      expect(document.activeElement).toBe(tab(name))
      expectOpen(name, heading)
    }
  })

  it('leave an arrow with a modifier key to the browser', () => {
    tab('Overview').focus()
    // fireEvent returns false when the page took the key for itself.
    expect(fireEvent.keyDown(tab('Overview'), { key: 'ArrowRight', altKey: true })).toBe(true)
    expectOpen('Overview', 'About This Course')
  })

  it('take one stop in the Tab order, before the panel', async () => {
    await userEvent.click(tab('Curriculum'))
    await userEvent.tab()
    expect(document.activeElement).toBe(screen.getByRole('tabpanel'))
    await userEvent.tab({ shift: true })
    expect(document.activeElement).toBe(tab('Curriculum'))
  })
})

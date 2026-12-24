// A page stays mounted when its slug or filters change, so the answer to the
// old address can arrive after the answer to the new one. It must be dropped.
import { act, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { ComponentType } from 'react'
import { Link, MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import BlogPage from './BlogPage'
import BlogPostPage from './BlogPostPage'
import StepBasedExercisePage from './StepBasedExercisePage'
import WagtailCourseDetailPage from './WagtailCourseDetailPage'
import WagtailCoursesPage from './WagtailCoursesPage'
import WagtailExerciseListPage from './WagtailExerciseListPage'
import WagtailExercisePage from './WagtailExercisePage'

vi.mock('../contexts/AuthContext', () => ({ useAuth: () => ({ user: { can_use_ai: true }, isAuthenticated: true }) }))
vi.mock('../contexts/ThemeContext', () => ({ useTheme: () => ({ theme: 'frost', setTheme: () => {} }) }))

const exercise = (title: string) => ({
  id: 1, title, slug: title, difficulty: 'easy', points: 10, programming_language: 'python',
  layout_type: 'standard', description: '', exercise_type: 'project',
})
const course = (title: string) => ({
  id: 1, title, slug: title, short_description: 'Short', lesson_count: 0, difficulty_level: 'easy',
  categories: [], skill_level: null, instructor: null, is_free: true, price: null, lessons: [],
  chapters: [], next_lesson: null, welcome: [], welcome_due: false,
})
const post = (title: string) => ({ id: 1, title, slug: title, categories: [], tags: [], body: [], intro: '', related_posts: [] })

interface Case {
  Page: ComponentType
  path: string
  from: string
  to: string
  /** Part of the address of the request that `from` and `to` make. */
  old: string
  next: string
  answer: (title: string) => unknown
}

const cases: [string, Case][] = [
  ['course', {
    Page: WagtailCourseDetailPage, path: '/courses/:courseSlug', from: '/courses/a', to: '/courses/b',
    old: '/courses/a/', next: '/courses/b/', answer: course,
  }],
  ['course list', {
    Page: WagtailCoursesPage, path: '/courses', from: '/courses?search=a', to: '/courses?search=b',
    old: 'search=a', next: 'search=b', answer: (title) => ({ courses: [course(title)], pagination: {} }),
  }],
  ['blog', {
    Page: BlogPage, path: '/blog', from: '/blog?search=a', to: '/blog?search=b',
    old: 'search=a', next: 'search=b', answer: (title) => ({ posts: [post(title)], pagination: {} }),
  }],
  ['blog post', {
    Page: BlogPostPage, path: '/blog/:slug', from: '/blog/a', to: '/blog/b',
    old: '/blog/a/', next: '/blog/b/', answer: post,
  }],
  ['exercise', {
    Page: WagtailExercisePage, path: '/exercises/:exerciseSlug', from: '/exercises/a', to: '/exercises/b',
    old: '/wagtail/exercises/a/', next: '/wagtail/exercises/b/', answer: exercise,
  }],
  ['step exercise', {
    Page: StepBasedExercisePage, path: '/step-exercises/:exerciseSlug', from: '/step-exercises/a', to: '/step-exercises/b',
    old: '/wagtail/step-exercises/a/', next: '/wagtail/step-exercises/b/',
    answer: (title) => ({
      ...exercise(title), require_sequential: true, total_points: 5,
      steps: [{ title: 'Step', description: '', exercise_type: 'code', points: 5, template: '' }],
    }),
  }],
  ['exercise list', {
    Page: WagtailExerciseListPage, path: '/exercises', from: '/exercises?page=1', to: '/exercises?page=2',
    old: 'page=1&', next: 'page=2&', answer: (title) => ({ exercises: [exercise(title)], pagination: {} }),
  }],
]

const reply = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status })

/** Everything the page asks for beside the content under test. */
function sideAnswer(url: string): Response {
  if (url.includes('/enrollment-status/')) return reply({ enrolled: false, enrollment: null })
  if (url.endsWith('/exercises/')) return reply({ exercises: [] })
  if (url.includes('/blog/categories/')) return reply({ categories: [] })
  return reply({ skill_levels: [] })
}

describe.each(cases)('the %s page', (_name, { Page, path, from, to, old, next, answer }) => {
  let settle: Map<string, (response: Response) => void>
  let fetchMock: ReturnType<typeof vi.fn>

  beforeEach(() => {
    vi.spyOn(console, 'log').mockImplementation(() => {})
    vi.spyOn(console, 'error').mockImplementation(() => {})
    settle = new Map()
    fetchMock = vi.fn((url: string) => {
      const key = [old, next].find((part) => url.endsWith(part) || (part.includes('=') && url.includes(part)))
      return key ? new Promise((resolve) => settle.set(key, resolve)) : Promise.resolve(sideAnswer(url))
    })
    vi.stubGlobal('fetch', fetchMock)
  })

  afterEach(() => {
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
  })

  async function moveOn() {
    render(
      <MemoryRouter initialEntries={[from]}>
        <Routes>
          <Route path={path} element={<Page />} />
        </Routes>
        <Link to={to}>move on</Link>
      </MemoryRouter>,
    )
    await userEvent.click(screen.getByRole('link', { name: 'move on' }))
    expect([...settle.keys()]).toEqual([old, next])
  }

  const send = (part: string, response: Response) =>
    act(async () => {
      settle.get(part)?.(response)
      await new Promise((resolve) => setTimeout(resolve))
    })

  const shown = (title: string) => screen.queryAllByText(title, { exact: false }).length > 0

  it('keeps the newer content when the older answer comes last', async () => {
    await moveOn()
    await send(next, reply(answer('NewTitle')))
    expect(shown('NewTitle')).toBe(true)
    await send(old, reply(answer('OldTitle')))
    expect(shown('OldTitle')).toBe(false)
    expect(shown('NewTitle')).toBe(true)
  })

  it('ignores the older request failing last', async () => {
    await moveOn()
    await send(next, reply(answer('NewTitle')))
    await send(old, reply({ error: 'gone' }, 404))
    expect(shown('NewTitle')).toBe(true)
  })

  it('does not show the older content while the newer is on its way', async () => {
    await moveOn()
    await send(old, reply(answer('OldTitle')))
    expect(shown('OldTitle')).toBe(false)
  })

  it('sends the login cookies', async () => {
    await moveOn()
    for (const [, init] of fetchMock.mock.calls) expect(init).toMatchObject({ credentials: 'include' })
  })
})

import { render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import WagtailCourseDetailPage from './WagtailCourseDetailPage'

const get = vi.hoisted(() => vi.fn())
vi.mock('../utils/api', () => ({ api: { get, post: vi.fn() } }))
vi.mock('../contexts/AuthContext', () => ({
  useAuth: () => ({ user: { can_use_ai: true }, isAuthenticated: true }),
}))

type Lesson = { slug: string; title: string; lesson_number: number; completed: boolean }

function serve(lessons: Lesson[], nextLesson: string | null, exercises: unknown[] = []) {
  const course = {
    id: 1, title: 'A course', slug: 'a', short_description: 'Short', lesson_count: lessons.length,
    difficulty_level: 'easy', categories: [], skill_level: null, instructor: null,
    is_free: true, price: null, lessons, chapters: [], next_lesson: nextLesson,
  }
  get.mockImplementation(async (url: string) => {
    if (url === '/learning/courses/a/') return { data: course }
    if (url === '/learning/courses/a/exercises/') return { data: { exercises } }
    if (url === '/learning/courses/a/enrollment-status/') {
      return { data: { enrolled: true, enrollment: { progress_percentage: 0 } } }
    }
    return { data: {} }
  })
}

function show() {
  render(
    <MemoryRouter initialEntries={['/courses/a']}>
      <Routes>
        <Route path="/courses/:courseSlug" element={<WagtailCourseDetailPage />} />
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

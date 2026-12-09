import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import WagtailCoursesPage from './WagtailCoursesPage'
import WagtailCourseDetailPage from './WagtailCourseDetailPage'

const get = vi.hoisted(() => vi.fn())
vi.mock('../utils/api', () => ({ api: { get, post: vi.fn() } }))
vi.mock('../contexts/AuthContext', () => ({
  useAuth: () => ({ user: null, isAuthenticated: false }),
}))

const course = (extra: Record<string, unknown>) => ({
  id: 1, title: 'Paid course', slug: 'paid', short_description: 'Short', lesson_count: 3,
  difficulty_level: 'easy', categories: [], skill_level: null, instructor: null,
  is_free: false, price: null, ...extra,
})

function serve(c: Record<string, unknown>) {
  get.mockImplementation(async (url: string) => {
    if (url === '/learning/courses/') return { data: { courses: [c], pagination: {} } }
    if (url === '/learning/') return { data: { skill_levels: [] } }
    if (url === '/learning/courses/paid/') return { data: c }
    if (url === '/learning/courses/paid/exercises/') {
      return { data: { exercises: [{ id: 9, title: 'Ex', difficulty: 'easy', points: 5 }] } }
    }
    return { data: {} }
  })
}

async function list() {
  render(<MemoryRouter><WagtailCoursesPage /></MemoryRouter>)
  await screen.findByText('Paid course')
}

async function detail() {
  render(
    <MemoryRouter initialEntries={['/courses/paid']}>
      <Routes><Route path="/courses/:courseSlug" element={<WagtailCourseDetailPage />} /></Routes>
    </MemoryRouter>,
  )
  await screen.findByRole('heading', { name: 'Paid course' })
  await userEvent.click(screen.getByRole('button', { name: 'Curriculum' }))
  await waitFor(() => expect(screen.getByText('Ex')).toBeTruthy())
}

describe('a paid course with no price', () => {
  beforeEach(() => get.mockReset())

  it('card shows no price', async () => {
    serve(course({}))
    await list()
    expect(screen.queryByText(/\$/)).toBeNull()
  })

  it('card shows the price when one is set', async () => {
    serve(course({ price: '19.00' }))
    await list()
    expect(screen.getByText('$19.00')).toBeTruthy()
  })

  it('detail shows no price and no "Purchase required"', async () => {
    serve(course({}))
    await detail()
    expect(screen.queryByText(/\$/)).toBeNull()
    expect(screen.queryByText('Purchase required')).toBeNull()
  })

  it('detail shows the price and "Purchase required" when a price is set', async () => {
    serve(course({ price: '19.00' }))
    await detail()
    expect(screen.getAllByText('$19.00').length).toBeGreaterThan(0)
    expect(screen.getByText('Purchase required')).toBeTruthy()
  })
})

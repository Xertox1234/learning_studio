import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import WagtailLessonPage from './WagtailLessonPage'
import { api } from '../utils/api'

vi.mock('../contexts/AuthContext', () => ({ useAuth: () => ({ isAuthenticated: true }) }))
vi.mock('../contexts/ThemeContext', () => ({ useTheme: () => ({ theme: 'light' }) }))
vi.mock('../utils/api', () => ({ api: { get: vi.fn(), post: vi.fn() } }))

const lesson = {
  id: 42, title: 'Loops', slug: 'loops', lesson_number: 2, estimated_duration: '5 minutes',
  intro: '<p>Intro</p>', objectives: [], content: [], resources: [],
  course: { id: 7, slug: 'python', title: 'Python' },
  navigation: { previous: null, next: null },
}

describe('WagtailLessonPage', () => {
  afterEach(() => vi.clearAllMocks())

  // The progress routes look lessons up in apps.learning, whose ids are not
  // Wagtail page ids, so the page must neither read nor write progress by id.
  it('does not read or write progress with a Wagtail page id', async () => {
    vi.mocked(api.get).mockResolvedValue({ data: lesson, status: 200, statusText: 'OK' })
    render(
      <MemoryRouter initialEntries={['/courses/python/lessons/loops']}>
        <Routes>
          <Route path="/courses/:courseSlug/lessons/:lessonSlug" element={<WagtailLessonPage />} />
        </Routes>
      </MemoryRouter>
    )
    await screen.findByRole('heading', { name: 'Loops' })

    expect(vi.mocked(api.get).mock.calls.map(([url]) => url)).toEqual([
      '/learning/courses/python/lessons/loops/',
    ])
    expect(screen.queryByRole('button', { name: /mark complete/i })).toBeNull()
    expect(api.post).not.toHaveBeenCalled()
  })
})

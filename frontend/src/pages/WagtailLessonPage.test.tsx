import { describe, it, expect, vi, afterEach } from 'vitest'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import WagtailLessonPage from './WagtailLessonPage'
import { api } from '../utils/api'

const auth = vi.hoisted(() => ({ isAuthenticated: true }))
vi.mock('../contexts/AuthContext', () => ({ useAuth: () => auth }))
vi.mock('../contexts/ThemeContext', () => ({ useTheme: () => ({ theme: 'frost', setTheme: () => {} }) }))
vi.mock('../utils/api', () => ({ api: { get: vi.fn(), post: vi.fn() } }))

const LESSON_URL = '/learning/courses/python/lessons/loops/'

const lesson = {
  id: 42, title: 'Loops', slug: 'loops', lesson_number: 2, estimated_duration: '5 minutes',
  intro: '<p>Intro</p>', objectives: [], resources: [],
  content: [{ type: 'text', value: '<p>Read this.</p>' }],
  course: { id: 7, slug: 'python', title: 'Python' },
  navigation: { previous: null, next: null },
}

const ok = (data: unknown) => ({ data, status: 200, statusText: 'OK' })

const POINTS = { earned: 6, possible: 10 }

const show = async ({ completed = false } = {}) => {
  vi.mocked(api.get).mockImplementation(async (url: string) =>
    url === LESSON_URL
      ? ok(lesson)
      : ok({ completed, completed_at: completed ? '2026-12-05T10:00:00Z' : null, points: completed ? POINTS : null })
  )
  vi.mocked(api.post).mockResolvedValue(ok({ completed: true, points: POINTS }))
  render(
    <MemoryRouter initialEntries={['/courses/python/lessons/loops']}>
      <Routes>
        <Route path="/courses/:courseSlug/lessons/:lessonSlug" element={<WagtailLessonPage />} />
      </Routes>
    </MemoryRouter>
  )
  await screen.findByRole('heading', { name: 'Loops' })
}

// Past the opening card, then past the lesson's one reading card.
const finish = () => {
  fireEvent.click(screen.getByRole('button', { name: /start/i }))
  fireEvent.click(screen.getByRole('button', { name: /continue/i }))
}

describe('WagtailLessonPage', () => {
  afterEach(() => {
    vi.clearAllMocks()
    auth.isAuthenticated = true
  })

  it('records the lesson when a learner reaches the end', async () => {
    await show()
    await waitFor(() =>
      expect(vi.mocked(api.get).mock.calls.map(([url]) => url)).toEqual([LESSON_URL, `${LESSON_URL}progress/`])
    )
    expect(screen.queryByText('Completed')).toBeNull()

    finish()

    await waitFor(() => expect(api.post).toHaveBeenCalledWith(`${LESSON_URL}complete/`))
    expect(await screen.findByText('You earned 6 of 10 points.')).toBeTruthy()
    expect(await screen.findByText('Completed')).toBeTruthy()
  })

  it('says when the progress could not be saved, and saves it on retry', async () => {
    await show()
    vi.mocked(api.post).mockRejectedValueOnce(new Error('Network Error'))
    finish()

    const retry = await screen.findByRole('button', { name: 'Try again' })
    expect(screen.getByText(/couldn't save your progress/i)).toBeTruthy()
    fireEvent.click(retry)

    expect(await screen.findByText('Completed')).toBeTruthy()
    expect(api.post).toHaveBeenCalledTimes(2)
    expect(screen.queryByText(/couldn't save your progress/i)).toBeNull()
  })

  it('shows a lesson the learner finished before as completed', async () => {
    await show({ completed: true })
    expect(await screen.findByText('Completed, 6 of 10 points')).toBeTruthy()
  })

  it('reads and records no progress for a visitor', async () => {
    auth.isAuthenticated = false
    await show()
    finish()
    await screen.findByText('Lesson complete')

    expect(vi.mocked(api.get).mock.calls.map(([url]) => url)).toEqual([LESSON_URL])
    expect(api.post).not.toHaveBeenCalled()
    expect(screen.queryByText('Completed')).toBeNull()
    const signIn = screen.getByRole('link', { name: /sign in/i })
    expect(signIn.getAttribute('href')).toBe('/login')
    expect(screen.getByText(/to save your progress/i)).toBeTruthy()
  })
})

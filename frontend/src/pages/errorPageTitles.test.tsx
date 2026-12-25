// A page that stays mounted from one item to the next must not keep the last one's title.
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { Link, MemoryRouter, Route, Routes } from 'react-router-dom'
import type { ComponentType } from 'react'
import { afterEach, expect, it, vi } from 'vitest'
import BlogPostPageJs from './BlogPostPage'
import StepBasedExercisePageJs from './StepBasedExercisePage'

vi.mock('../contexts/AuthContext', () => ({ useAuth: () => ({ isAuthenticated: false, user: null }) }))
vi.mock('../contexts/ThemeContext', () => ({ useTheme: () => ({ theme: 'frost', setTheme: () => {} }) }))

const BlogPostPage = BlogPostPageJs as unknown as ComponentType
const StepBasedExercisePage = StepBasedExercisePageJs as unknown as ComponentType

afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

const post = { id: 1, title: 'First', slug: 'first', body: [], tags: [], categories: [], related_posts: [] }
const exercise = {
  id: 1, title: 'First', slug: 'first', description: '', difficulty: 'easy', total_points: 0,
  steps: [{ title: 'Read', description: '', exercise_type: 'code', template: '', points: 0 }],
}

it.each([
  ['blog post', '/blog/:slug', BlogPostPage, post, 'Post Not Found'],
  ['step exercise', '/step-exercises/:exerciseSlug', StepBasedExercisePage, exercise, 'Exercise Not Found'],
])('a missing %s does not keep the title of the one before', async (_, path, Page, item, heading) => {
  vi.spyOn(console, 'error').mockImplementation(() => {})
  vi.stubGlobal('fetch', vi.fn(async (url: string) =>
    String(url).includes('gone') ? new Response('{}', { status: 404 }) : new Response(JSON.stringify(item))))
  const at = (slug: string) => path.replace(/:\w+/, slug)
  render(
    <MemoryRouter initialEntries={[at('first')]}>
      <Link to={at('gone')}>next</Link>
      <Routes>
        <Route path={path} element={<Page />} />
      </Routes>
    </MemoryRouter>,
  )
  await waitFor(() => expect(document.title).toBe('First | Learning Studio'))
  fireEvent.click(screen.getByRole('link', { name: 'next' }))
  await screen.findByRole('heading', { name: heading })
  await waitFor(() => expect(document.title).toBe(`${heading} | Learning Studio`))
})

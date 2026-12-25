import { render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'
import BlogPostPage from './BlogPostPage'
import { api } from '../utils/api'

vi.mock('../utils/api', () => ({ api: { get: vi.fn() } }))

const refused = (status: number, data: unknown) =>
  Object.assign(new Error(`HTTP error! status: ${status}`), { response: { status, data } })

describe('BlogPostPage', () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  it.each([
    ['a missing post', refused(404, { detail: 'Not found.' }), 'Post Not Found', 'Blog post not found.'],
    ['a server fault', refused(500, { error: 'Failed to fetch blog post' }), 'Post Could Not Be Loaded', 'Failed to load blog post. Please try again later.'],
    ['no answer', new TypeError('Failed to fetch'), 'Post Could Not Be Loaded', 'Failed to load blog post. Please try again later.'],
  ])('heads %s by what went wrong', async (_name, error, heading, text) => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    vi.mocked(api.get).mockRejectedValue(error)
    render(
      <MemoryRouter initialEntries={['/blog/a-post']}>
        <Routes>
          <Route path="/blog/:slug" element={<BlogPostPage />} />
        </Routes>
      </MemoryRouter>,
    )
    expect((await screen.findByRole('heading', { level: 1 })).textContent).toBe(heading)
    expect(screen.getByRole('alert').textContent).toBe(text)
    await waitFor(() => expect(document.title).toBe(`${heading} | Learning Studio`))
  })
})

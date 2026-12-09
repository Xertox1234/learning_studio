import { render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import UpgradeBanner from '../components/common/UpgradeBanner'
import { UpgradeBannerProvider } from '../components/common/UpgradeBannerProvider'
import WagtailCourseDetailPage from './WagtailCourseDetailPage'

const get = vi.hoisted(() => vi.fn())
vi.mock('../utils/api', () => ({ api: { get, post: vi.fn() } }))
vi.mock('../contexts/AuthContext', () => ({
  useAuth: () => ({ user: { can_use_ai: false }, isAuthenticated: true }),
}))

function serve(isFree: boolean, price: string | null = null) {
  const course = {
    id: 1, title: 'A course', slug: 'a', short_description: 'Short', lesson_count: 3,
    difficulty_level: 'easy', categories: [], skill_level: null, instructor: null,
    is_free: isFree, price,
  }
  get.mockImplementation(async (url: string) => {
    if (url === '/learning/courses/a/') return { data: course }
    if (url === '/learning/courses/a/exercises/') return { data: { exercises: [] } }
    return { data: {} }
  })
}

// The layout's shape: the banner sits beside the routed page under one provider.
async function show() {
  render(
    <MemoryRouter initialEntries={['/courses/a']}>
      <UpgradeBannerProvider>
        <UpgradeBanner />
        <Routes>
          <Route path="/courses/:courseSlug" element={<WagtailCourseDetailPage />} />
        </Routes>
      </UpgradeBannerProvider>
    </MemoryRouter>,
  )
  await screen.findByRole('heading', { name: 'A course' })
}

describe('upgrade banner on the course detail page', () => {
  beforeEach(() => {
    get.mockReset()
    sessionStorage.clear()
  })

  it('is hidden on a free course', async () => {
    serve(true)
    await show()
    await waitFor(() => expect(screen.queryByText(/free AI help/i)).toBeNull())
  })

  it('still shows on a priced course whose old free box is ticked', async () => {
    serve(true, '19.00')
    await show()
    expect(screen.getByText(/free AI help/i)).toBeTruthy()
  })

  it('still shows on a paid course', async () => {
    serve(false)
    await show()
    expect(screen.getByText(/free AI help/i)).toBeTruthy()
  })
})

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import WagtailExercisePage from './WagtailExercisePage'

vi.mock('../contexts/AuthContext', () => ({ useAuth: () => ({ isAuthenticated: false }) }))
vi.mock('../contexts/ThemeContext', () => ({ useTheme: () => ({ theme: 'light' }) }))
vi.mock('../components/code-editor/FillInBlankExercise', () => ({
  default: () => <div data-testid="fill-blank" />,
}))
vi.mock('../components/code-editor/EditableCodePlayground', () => ({
  default: ({ initialCode }: { initialCode: string }) => <div data-testid="playground">{initialCode}</div>,
}))

const exercise = (extra: Record<string, unknown>) => ({
  id: 1, title: 'An exercise', slug: 'an-exercise', difficulty: 'easy', points: 10,
  programming_language: 'python', layout_type: 'standard', show_sidebar: false,
  description: '<p>Do it.</p>', starter_code: 'print("start")', template_code: '',
  exercise_type: 'fill_blank', ...extra,
})

const show = async (extra: Record<string, unknown>) => {
  vi.stubGlobal('fetch', vi.fn(async () => ({ ok: true, json: async () => exercise(extra) })))
  render(
    <MemoryRouter initialEntries={['/exercises/an-exercise']}>
      <Routes>
        <Route path="/exercises/:exerciseSlug" element={<WagtailExercisePage />} />
      </Routes>
    </MemoryRouter>
  )
  // The fullscreen layout has no heading, so wait for the loading text to go.
  await waitFor(() => expect(screen.queryByText('Loading exercise...')).toBeNull())
}

describe('WagtailExercisePage', () => {
  beforeEach(() => vi.spyOn(console, 'log').mockImplementation(() => {}))
  afterEach(() => {
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
  })

  it('shows a fill-in-the-blank exercise in the blank editor', async () => {
    await show({ exercise_type: 'fill_blank' })
    expect(screen.getByTestId('fill-blank')).toBeTruthy()
    expect(screen.queryByTestId('playground')).toBeNull()
  })

  // Only the blank editor draws its own title, so the other types keep the
  // standard layout even when the page asks for fullscreen.
  for (const layout_type of ['standard', 'fullscreen']) {
    it(`shows a coding exercise in an editor that runs code (${layout_type})`, async () => {
      await show({ exercise_type: 'coding', layout_type })
      expect(screen.getByTestId('playground').textContent).toBe('print("start")')
      expect(screen.queryByTestId('fill-blank')).toBeNull()
      expect(screen.getByRole('heading', { name: 'An exercise' })).toBeTruthy()
    })
  }

  it('shows no editor for a coding exercise in another language', async () => {
    await show({ exercise_type: 'coding', programming_language: 'javascript' })
    expect(screen.queryByTestId('playground')).toBeNull()
    expect(screen.getByRole('status').textContent).toContain('Only Python')
  })

  it('shows a project its instructions and no editor', async () => {
    await show({
      exercise_type: 'project',
      exercise_content: [{ type: 'instruction', value: '<p>Build a calculator.</p>' }],
    })
    expect(screen.getByText(/Work through this project/)).toBeTruthy()
    expect(screen.getByText('Build a calculator.')).toBeTruthy()
    expect(screen.queryByTestId('fill-blank')).toBeNull()
    expect(screen.queryByTestId('playground')).toBeNull()
  })

  for (const exercise_type of ['multiple_choice', 'quiz']) {
    it(`says a ${exercise_type} exercise cannot be shown`, async () => {
      await show({ exercise_type, layout_type: 'fullscreen' })
      expect(screen.getByRole('status').textContent).toContain('cannot be shown here yet')
      expect(screen.queryByTestId('fill-blank')).toBeNull()
    })
  }
})

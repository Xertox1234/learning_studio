import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, waitFor, fireEvent } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import WagtailExercisePage from './WagtailExercisePage'

const auth = vi.hoisted(() => ({ isAuthenticated: false, user: null as null | { can_use_ai: boolean } }))
vi.mock('../contexts/AuthContext', () => ({ useAuth: () => auth }))
vi.mock('../contexts/ThemeContext', () => ({ useTheme: () => ({ theme: 'frost', setTheme: () => {} }) }))
vi.mock('../components/code-editor/FillBlankPuzzle', () => ({
  default: ({ hintTarget, tutor, onChatOpenChange }: {
    hintTarget?: unknown
    tutor?: unknown
    onChatOpenChange?: (open: boolean) => void
  }) => (
    <>
      <button onClick={() => onChatOpenChange?.(true)}>mock open chat</button>
      <div data-testid="fill-blank">{JSON.stringify(hintTarget)}</div>
      <div data-testid="tutor">{JSON.stringify(tutor)}</div>
    </>
  ),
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
    auth.user = null
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
  })

  it('shows a fill-in-the-blank exercise in the blank editor', async () => {
    await show({ exercise_type: 'fill_blank' })
    expect(screen.getByTestId('fill-blank').textContent).toBe('{"pageId":1,"puzzleKey":""}')
    expect(JSON.parse(screen.getByTestId('tutor').textContent ?? '')).toEqual({
      pageId: 1, cardKey: '', costsPoints: false, mode: 'ai', upgrade: false,
    })
    expect(screen.queryByTestId('playground')).toBeNull()
  })

  it('gives the exercise the full width on a wide screen while the tutor chat is open', async () => {
    await show({ exercise_type: 'fill_blank', show_sidebar: true, exercise_content: [] })
    const main = screen.getByTestId('fill-blank').closest('.lg\\:col-span-2') as HTMLElement
    expect(main.className).not.toContain('xl:col-span-3')
    fireEvent.click(screen.getByRole('button', { name: 'mock open chat' }))
    expect(main.className).toContain('xl:col-span-3')
  })

  it('gives the hints, with no upgrade note, on a free course', async () => {
    auth.user = { can_use_ai: true }
    await show({ exercise_type: 'fill_blank', course_is_free: true })
    expect(JSON.parse(screen.getByTestId('tutor').textContent ?? '')).toMatchObject({
      mode: 'scripted', upgrade: false, courseIsFree: true,
    })
  })

  it('gives the hints and the upgrade note when AI help has ended', async () => {
    auth.user = { can_use_ai: false }
    await show({ exercise_type: 'fill_blank', course_is_free: false })
    expect(JSON.parse(screen.getByTestId('tutor').textContent ?? '')).toMatchObject({
      mode: 'scripted', upgrade: true, courseIsFree: false,
    })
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

  const questions = [
    { id: 1, question: 'Which makes a list?', options: ['[1]', '(1,)'], correct: 0, explanation: 'Brackets.' },
  ]

  for (const exercise_type of ['multiple_choice', 'quiz']) {
    it(`asks the questions of a ${exercise_type} exercise and completes on a right answer`, async () => {
      await show({ exercise_type, layout_type: 'fullscreen', quiz: { questions } })
      expect(screen.getByText('Which makes a list?')).toBeTruthy()
      expect(screen.queryByText('Completed!')).toBeNull()
      fireEvent.click(screen.getByText('[1]'))
      fireEvent.click(screen.getByRole('button', { name: /Submit/ }))
      expect(screen.getByText('Completed!')).toBeTruthy()
    })
  }

  it('does not complete a quiz on a wrong answer', async () => {
    await show({ exercise_type: 'quiz', quiz: { questions } })
    fireEvent.click(screen.getByText('(1,)'))
    fireEvent.click(screen.getByRole('button', { name: /Submit/ }))
    expect(screen.getByText(/Brackets\./)).toBeTruthy()
    expect(screen.queryByText('Completed!')).toBeNull()
  })

  it('says so when a quiz has no questions', async () => {
    await show({ exercise_type: 'quiz', quiz: { questions: [] } })
    expect(screen.getByRole('status').textContent).toContain('no questions yet')
  })

  it.each([
    ['a missing exercise', 404, 'Exercise Not Found', 'Exercise not found.'],
    ['a server fault', 500, 'Exercise Could Not Be Loaded', 'Failed to load exercise. Please try again later.'],
  ])('heads %s by what went wrong', async (_name, status, heading, text) => {
    vi.spyOn(console, 'log').mockImplementation(() => {})
    vi.spyOn(console, 'error').mockImplementation(() => {})
    vi.stubGlobal('fetch', vi.fn(async () => new Response('{"error": "a reason"}', { status })))
    render(
      <MemoryRouter initialEntries={['/exercises/an-exercise']}>
        <Routes>
          <Route path="/exercises/:exerciseSlug" element={<WagtailExercisePage />} />
        </Routes>
      </MemoryRouter>,
    )
    expect((await screen.findByRole('heading', { level: 1 })).textContent).toBe(heading)
    expect(screen.getByText(text)).toBeTruthy()
  })
})

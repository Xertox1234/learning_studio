import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { act, render, screen, waitFor, fireEvent } from '@testing-library/react'
import { Link, MemoryRouter, Route, Routes } from 'react-router-dom'
import WagtailExercisePage from './WagtailExercisePage'

vi.mock('react-confetti-explosion', () => ({ default: () => null }))

const auth = vi.hoisted(() => ({ isAuthenticated: false, user: null as null | { can_use_ai: boolean } }))
vi.mock('../contexts/AuthContext', () => ({ useAuth: () => auth }))
vi.mock('../contexts/ThemeContext', () => ({ useTheme: () => ({ theme: 'frost', setTheme: () => {} }) }))
vi.mock('../components/code-editor/FillBlankPuzzle', () => ({
  default: ({ hintTarget, tutor, onChatOpenChange, onValidate, onSubmit }: {
    onValidate: (results: object, answers: object) => void
    onSubmit: (code: string, result: object, answers: object) => void
    hintTarget?: unknown
    tutor?: unknown
    onChatOpenChange?: (open: boolean) => void
  }) => (
    <>
      <button onClick={() => onChatOpenChange?.(true)}>mock open chat</button>
      <button onClick={() => onValidate({ '1': true }, { '1': 'x' })}>mock check</button>
      <button onClick={() => onSubmit('x', { output: 'boom', success: false }, { '1': 'x' })}>mock failed run</button>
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

  it.each(['standard', 'fullscreen'])('celebrates once, for four seconds, when it is solved (%s)', async (layout_type) => {
    await show({ exercise_type: 'fill_blank', layout_type })
    vi.useFakeTimers()
    try {
      fireEvent.click(screen.getByRole('button', { name: 'mock check' }))
      expect(screen.getByText('Exercise complete!')).toBeTruthy()
      expect(screen.queryByRole('button', { name: 'View Certificate' })).toBeNull()
      act(() => vi.advanceTimersByTime(2000))
      fireEvent.click(screen.getByRole('button', { name: 'mock failed run' }))
      act(() => vi.advanceTimersByTime(2000))
      expect(screen.queryByText('Exercise complete!')).toBeNull()
      fireEvent.click(screen.getByRole('button', { name: 'mock failed run' }))
      expect(screen.queryByText('Exercise complete!')).toBeNull()
    } finally {
      vi.useRealTimers()
    }
  })

  it('does not say that a failed run worked', async () => {
    await show({ exercise_type: 'fill_blank', show_sidebar: true })
    fireEvent.click(screen.getByRole('button', { name: 'mock failed run' }))
    expect(screen.getByText('Code execution failed')).toBeTruthy()
  })

  it('says that it is loading', async () => {
    const shown = show({ exercise_type: 'fill_blank' })
    expect(screen.getByRole('status').textContent).toBe('Loading exercise...')
    await shown
  })

  it("drops the last exercise's title and celebration when the next cannot be loaded", async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    vi.stubGlobal('fetch', vi.fn(async (url: string) =>
      String(url).includes('gone') ? new Response('{}', { status: 404 }) : new Response(JSON.stringify(exercise({})))))
    render(
      <MemoryRouter initialEntries={['/exercises/an-exercise']}>
        <Link to="/exercises/gone">another</Link>
        <Routes>
          <Route path="/exercises/:exerciseSlug" element={<WagtailExercisePage />} />
        </Routes>
      </MemoryRouter>,
    )
    fireEvent.click(await screen.findByRole('button', { name: 'mock check' }))
    await waitFor(() => expect(document.title).toBe('An exercise | Learning Studio'))
    fireEvent.click(screen.getByRole('link', { name: 'another' }))
    await screen.findByRole('heading', { name: 'Exercise Not Found' })
    await waitFor(() => expect(document.title).toBe('Exercise Not Found | Learning Studio'))
    expect(screen.queryByText('Exercise complete!')).toBeNull()
  })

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
    expect(screen.getByRole('alert').textContent).toBe(text)
    await waitFor(() => expect(document.title).toBe(`${heading} | Learning Studio`))
  })
})

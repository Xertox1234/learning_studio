import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest'
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import StepBasedExercisePage from './StepBasedExercisePage'

vi.mock('react-confetti-explosion', () => ({ default: () => null }))
vi.mock('../components/code-editor/RunButtonCodeEditor', () => ({ default: () => null }))

const auth = vi.hoisted(() => ({ user: null as null | { can_use_ai: boolean } }))
vi.mock('../contexts/AuthContext', () => ({ useAuth: () => ({ isAuthenticated: true, user: auth.user }) }))
vi.mock('../contexts/ThemeContext', () => ({ useTheme: () => ({ theme: 'frost', setTheme: () => {} }) }))
vi.mock('../components/code-editor/FillBlankPuzzle', async (importActual) => {
  const { default: Real } = await importActual<typeof import('../components/code-editor/FillBlankPuzzle')>()
  return { default: ({ exerciseData, onValidate, onSubmit, hintTarget, tutor, onChatOpenChange }: {
    exerciseData: { title: string; solutions: Record<string, unknown>; alternativeSolutions?: Record<string, unknown> }
    hintTarget?: unknown
    tutor?: unknown
    onChatOpenChange?: (open: boolean) => void
    onValidate: (r: Record<string, boolean>, a: Record<string, string>) => void
    onSubmit: (code: string, result: object, a: Record<string, string>) => void
  // A step without answers shows the real component, which refuses it.
  }) => Object.keys(exerciseData.solutions).length === 0 ? <Real exerciseData={exerciseData} /> : (
    <div>
      <p>Showing {exerciseData.title}</p>
      <p>Alternatives {JSON.stringify(exerciseData.alternativeSolutions)}</p>
      <p>Target {JSON.stringify(hintTarget)}</p>
      <p>Tutor {JSON.stringify(tutor)}</p>
      <button onClick={() => onChatOpenChange?.(true)}>mock open chat</button>
      <button onClick={() => onChatOpenChange?.(false)}>mock close chat</button>
      <button onClick={() => onValidate({ '1': true }, { '1': 'x' })}>mock check</button>
      <button onClick={() => onSubmit('x', { output: 'ok', success: true }, { '1': 'x' })}>mock run</button>
    </div>
  ) }
})

const step = (n: number) => ({
  title: `Step ${n}`, description: '<p>Do it.</p>', exercise_type: 'fill_blank', points: 5,
  template: '{{BLANK_1}}', solutions: { '1': 'x' }, alternative_solutions: { '1': ["'x'"] }, hints: [],
})

const show = async (extra: Record<string, unknown> = {}) => {
  vi.stubGlobal('fetch', vi.fn(async () => ({
    ok: true,
    json: async () => ({
      id: 1, title: 'Steps', slug: 'steps', description: '<p>Two steps.</p>', difficulty: 'easy',
      require_sequential: true, total_points: 10, steps: [step(1), step(2)], ...extra,
    }),
  })))
  render(
    <MemoryRouter initialEntries={['/step-exercises/steps']}>
      <Routes>
        <Route path="/step-exercises/:exerciseSlug" element={<StepBasedExercisePage />} />
      </Routes>
    </MemoryRouter>,
  )
  await screen.findByRole('heading', { level: 1, name: 'Steps' })
}

describe('StepBasedExercisePage', () => {
  afterEach(() => {
    auth.user = null
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
  })

  it("names the exercise in the browser tab", async () => {
    await show()
    // The title is set in an effect, which React runs a moment after the step
    // is on screen, so wait for it instead of reading it straight away.
    await waitFor(() => expect(document.title).toBe('Steps | Learning Studio'))
  })

  it('stays on a fill-blank step after a correct check, so the learner can run it', async () => {
    vi.spyOn(console, 'log').mockImplementation(() => {})
    await show()
    fireEvent.click(screen.getByRole('button', { name: 'mock check' }))
    await act(() => new Promise((r) => setTimeout(r, 1700)))
    expect(screen.getByText('Showing Step 1')).toBeTruthy()
  })

  it("hands the step's alternative solutions to the puzzle", async () => {
    vi.spyOn(console, 'log').mockImplementation(() => {})
    await show()
    expect(screen.getByText(`Alternatives {"1":["'x'"]}`)).toBeTruthy()
  })

  it('records hints against the exercise and the step', async () => {
    vi.spyOn(console, 'log').mockImplementation(() => {})
    await show()
    expect(screen.getByText('Target {"pageId":1,"puzzleKey":"step-0"}')).toBeTruthy()
  })

  it('counts a step once when the learner checks and then runs it', async () => {
    vi.spyOn(console, 'log').mockImplementation(() => {})
    await show()
    fireEvent.click(screen.getByRole('button', { name: 'mock check' }))
    fireEvent.click(screen.getByRole('button', { name: 'mock run' }))
    expect(screen.getAllByText(/5 \/ 10/).length).toBeGreaterThan(0)
    expect(screen.queryByText(/10 \/ 10/)).toBeNull()
  })

  it('asks the tutor about the step on screen, at no points cost', async () => {
    vi.spyOn(console, 'log').mockImplementation(() => {})
    await show()
    expect(screen.getByText('Tutor {"pageId":1,"cardKey":"step-0","costsPoints":false,"mode":"ai","upgrade":false}')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'mock check' }))
    fireEvent.click(screen.getByRole('button', { name: /Next Step/ }))
    await screen.findByText('Showing Step 2')
    expect(screen.getByText('Tutor {"pageId":1,"cardKey":"step-1","costsPoints":false,"mode":"ai","upgrade":false}')).toBeTruthy()
  })

  describe('with a step that cannot be shown', () => {
    const brokenPuzzle = { ...step(1), solutions: {} }
    const brokenQuiz = {
      ...step(2), exercise_type: 'quiz',
      solutions: { questions: [{ question: 'Which?', options: ['a', 'b'], correct: 5 }] },
    }
    const tab = (n: number) => screen.getByRole<HTMLButtonElement>('button', { name: new RegExp(`^Step ${n}(,|$)`) })
    const next = () => screen.getByRole<HTMLButtonElement>('button', { name: 'Next Step' })
    const notComplete = /couldn't be shown, so the exercise hasn't been marked as complete/

    beforeEach(() => {
      vi.spyOn(console, 'log').mockImplementation(() => {})
    })

    it.each([
      ['puzzle', brokenPuzzle, /puzzle can't be shown/],
      ['quiz', brokenQuiz, /quiz can't be shown/],
    ])('lets the learner pass a broken %s step with Next or the tabs, unearned', async (_name, broken, message) => {
      await show({ steps: [broken, step(2), step(3)] })
      expect(screen.getByRole('alert').textContent).toMatch(message)
      expect(tab(2).disabled).toBe(false)
      expect(tab(3).disabled).toBe(true)
      fireEvent.click(next())
      expect(screen.getByText('Showing Step 2')).toBeTruthy()
      fireEvent.click(tab(1))
      expect(screen.getByRole('alert').textContent).toMatch(message)
      fireEvent.click(tab(2))
      expect(screen.getByText('Showing Step 2')).toBeTruthy()
      // Not completed: no tick, no success message and no points.
      expect(tab(1).className).not.toContain('text-success')
      expect(screen.queryByText(/You earned/)).toBeNull()
      expect(screen.getByText('0 / 10 points')).toBeTruthy()
    })

    it('passes two broken steps in a row, but opens nothing past an unfinished sound step', async () => {
      await show({ steps: [step(1), brokenPuzzle, brokenQuiz, step(4)] })
      expect([1, 2, 3, 4].map((n) => tab(n).disabled)).toEqual([false, true, true, true])
      expect(next().disabled).toBe(true)
      fireEvent.click(screen.getByRole('button', { name: 'mock check' }))
      expect([1, 2, 3, 4].map((n) => tab(n).disabled)).toEqual([false, false, false, false])
      fireEvent.click(next())
      fireEvent.click(next())
      fireEvent.click(next())
      expect(screen.getByText('Showing Step 4')).toBeTruthy()
    })

    it('is not completed at the end, and says why once the other steps are done', async () => {
      await show({ steps: [brokenPuzzle, step(2)] })
      fireEvent.click(next())
      expect(screen.getByRole<HTMLButtonElement>('button', { name: 'Complete All Steps' }).disabled).toBe(true)
      const status = screen.getByRole('status')
      expect(status.textContent).toBe('')
      fireEvent.click(screen.getByRole('button', { name: 'mock check' }))
      // The region was there before its text, so the note is announced.
      expect(screen.getByRole('status')).toBe(status)
      expect(status.textContent).toMatch(notComplete)
      expect(screen.getByRole('link', { name: 'Back to Exercises' }).getAttribute('href')).toBe('/exercises')
      expect(screen.queryByText('All Steps Completed!')).toBeNull()
      expect(screen.queryByRole('link', { name: 'Complete Exercise' })).toBeNull()
      expect(screen.getByText('5 / 10 points')).toBeTruthy()
    })
  })

  describe('the points of a step', () => {
    const quiz = {
      ...step(1), exercise_type: 'quiz', points: 10,
      solutions: { questions: [1, 2, 3, 4, 5].map((n) => ({ question: `Q${n}`, options: [`right ${n}`, `wrong ${n}`], correct: 0 })) },
    }
    const code = { ...step(2), exercise_type: 'code', template: 'print(1)', solutions: {}, points: 5 }
    /** Answers the quiz with this many right answers. */
    const answer = (right: number) => {
      const retry = screen.queryByRole('button', { name: 'Retry Quiz' })
      if (retry) fireEvent.click(retry)
      for (let n = 1; n <= 5; n += 1) fireEvent.click(screen.getByLabelText(`${n <= right ? 'right' : 'wrong'} ${n}`))
      fireEvent.click(screen.getByRole('button', { name: 'Submit Quiz' }))
    }

    it('count once for a quiz passed again, and rise to a better score', async () => {
      await show({ total_points: 15, steps: [quiz, code] })
      answer(4)
      expect(screen.getByText('8 / 15 points')).toBeTruthy()
      expect(screen.getByText('You earned 8 of 10 points!')).toBeTruthy()
      expect(screen.getByText('8 / 10')).toBeTruthy()
      answer(3)
      expect(screen.getByText('8 / 15 points')).toBeTruthy()
      answer(5)
      expect(screen.getByText('10 / 15 points')).toBeTruthy()
      expect(screen.getByText('You earned 10 points!')).toBeTruthy()
    })

    it('reach the total for a step that is only read', async () => {
      await show({ total_points: 5, steps: [code] })
      fireEvent.click(screen.getByRole('button', { name: /I understand/ }))
      expect(screen.getByText('5 / 5 points')).toBeTruthy()
      expect(screen.getByText('You earned 5 points!')).toBeTruthy()
    })

    it('are not mentioned for a step worth none', async () => {
      await show({ total_points: 0, steps: [{ ...code, points: 0 }] })
      fireEvent.click(screen.getByRole('button', { name: /I understand/ }))
      expect(screen.getByText(/completed this step/)).toBeTruthy()
      expect(screen.queryByText(/You earned/)).toBeNull()
    })
  })

  describe('for keyboard and screen reader', () => {
    const reading = (n: number, template = '') => ({ ...step(n), title: `Reading ${n}`, exercise_type: 'code', template, solutions: {} })
    const press = async (name: string | RegExp) => {
      const target = screen.getByRole('button', { name })
      target.focus()
      await userEvent.keyboard('{Enter}')
    }
    const heading = (n: number) => screen.getByRole('heading', { level: 2, name: new RegExp(`Reading ${n}$`) })

    it('moves focus to the heading of the step that Continue, Next and Previous open', async () => {
      await show({ require_sequential: false, steps: [reading(1), reading(2, 'print(1)'), reading(3)] })
      expect(document.activeElement).toBe(document.body)
      await press('Continue →')
      expect(document.activeElement).toBe(heading(2))
      await press('Next Step')
      expect(document.activeElement).toBe(heading(3))
      await press('Previous Step')
      await press('Previous Step')
      expect(document.activeElement).toBe(heading(1))
    })

    it('leaves focus on a tab', async () => {
      await show({ require_sequential: false, steps: [reading(1), reading(2)] })
      await press(/^Step 2/)
      expect(heading(2)).toBeTruthy()
      expect(document.activeElement).toBe(screen.getByRole('button', { name: /^Step 2/ }))
    })

    it('moves focus on to the way forward when "I understand" goes away', async () => {
      await show({ steps: [reading(1, 'print(1)'), reading(2, 'print(2)')] })
      await press(/I understand/)
      expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Next Step' }))
      await press('Next Step')
      await press(/I understand/)
      expect(document.activeElement).toBe(screen.getByRole('link', { name: 'Complete Exercise' }))
    })

    it('goes to the heading when there is no way forward yet, and to the link past a broken step', async () => {
      await show({ require_sequential: false, steps: [reading(1, 'print(1)'), reading(2, 'print(2)')] })
      await press('Next Step')
      await press(/I understand/)
      expect(document.activeElement).toBe(heading(2))
      cleanup()
      await show({ steps: [{ ...step(1), solutions: {} }, reading(2, 'print(2)')] })
      await press('Next Step')
      await press(/I understand/)
      expect(document.activeElement).toBe(screen.getByRole('link', { name: 'Back to Exercises' }))
    })

    it('says which tab is current, completed or locked', async () => {
      await show({ steps: [step(1), step(2), step(3)] })
      const tabs = () => screen.getAllByRole('button', { name: /^Step \d/ }).map((t) => [t.textContent, t.getAttribute('aria-current')])
      expect(tabs()).toEqual([['Step 1', 'step'], ['Step 2, locked', null], ['Step 3, locked', null]])
      fireEvent.click(screen.getByRole('button', { name: 'mock check' }))
      expect(tabs()).toEqual([['Step 1, completed', 'step'], ['Step 2', null], ['Step 3, locked', null]])
    })

    it('announces the success message in a region that was there before it', async () => {
      await show()
      const regions = [...document.querySelectorAll('[aria-live="polite"]')]
      fireEvent.click(screen.getByRole('button', { name: 'mock check' }))
      expect(screen.getByText(/You earned/).closest('[aria-live="polite"]')).toBeTruthy()
      expect(regions).toContain(screen.getByText(/You earned/).closest('[aria-live="polite"]'))
    })

    it('says that it is loading', async () => {
      const shown = show()
      expect(screen.getByRole('status').textContent).toBe('Loading exercise...')
      await shown
    })
  })

  describe('general hints', () => {
    const general_hints = [{ hint_text: '<p>Look back.</p>', show_after_step: 1 }]
    it('have no box until the first of them opens', async () => {
      await show({ general_hints })
      expect(screen.queryByText('General Hints')).toBeNull()
      fireEvent.click(screen.getByRole('button', { name: 'mock check' }))
      fireEvent.click(screen.getByRole('button', { name: 'Next Step' }))
      expect(screen.getByRole('heading', { name: 'General Hints' })).toBeTruthy()
      expect(screen.getByText('Look back.')).toBeTruthy()
    })
  })

  it('celebrates once when the last step is done, and not again when it is run', async () => {
    await show({ steps: [step(1)] })
    expect(screen.queryByText('Exercise complete!')).toBeNull()
    vi.useFakeTimers()
    try {
      fireEvent.click(screen.getByRole('button', { name: 'mock check' }))
      expect(screen.getByText('Exercise complete!')).toBeTruthy()
      expect(screen.queryByRole('button', { name: 'View Certificate' })).toBeNull()
      act(() => vi.advanceTimersByTime(2000))
      fireEvent.click(screen.getByRole('button', { name: 'mock run' }))
      act(() => vi.advanceTimersByTime(2000))
      expect(screen.queryByText('Exercise complete!')).toBeNull()
      fireEvent.click(screen.getByRole('button', { name: 'mock run' }))
      expect(screen.queryByText('Exercise complete!')).toBeNull()
    } finally {
      vi.useRealTimers()
    }
  })

  it('gives the exercise the full width on a wide screen while the tutor chat is open', async () => {
    vi.spyOn(console, 'log').mockImplementation(() => {})
    await show()
    const main = screen.getByText('Showing Step 1').closest('.lg\\:col-span-2') as HTMLElement
    expect(main.className).not.toContain('xl:col-span-3')
    fireEvent.click(screen.getByRole('button', { name: 'mock open chat' }))
    expect(main.className).toContain('xl:col-span-3')
    fireEvent.click(screen.getByRole('button', { name: 'mock close chat' }))
    expect(main.className).not.toContain('xl:col-span-3')
  })

  const tutor = () => JSON.parse((screen.getByText(/^Tutor /).textContent ?? '').slice('Tutor '.length))

  it('gives the hints, with no upgrade note, on a free course', async () => {
    vi.spyOn(console, 'log').mockImplementation(() => {})
    auth.user = { can_use_ai: true }
    await show({ course_is_free: true })
    expect(tutor()).toMatchObject({ mode: 'scripted', upgrade: false, courseIsFree: true })
  })

  it('gives the hints and the upgrade note when AI help has ended', async () => {
    vi.spyOn(console, 'log').mockImplementation(() => {})
    auth.user = { can_use_ai: false }
    await show({ course_is_free: false })
    expect(tutor()).toMatchObject({ mode: 'scripted', upgrade: true, courseIsFree: false })
  })

  it.each([
    ['a missing exercise', 404, 'Exercise Not Found', 'Exercise not found.'],
    ['a server fault', 500, 'Exercise Could Not Be Loaded', 'Failed to load exercise. Please try again later.'],
  ])('heads %s by what went wrong', async (_name, status, heading, text) => {
    vi.spyOn(console, 'log').mockImplementation(() => {})
    vi.spyOn(console, 'error').mockImplementation(() => {})
    vi.stubGlobal('fetch', vi.fn(async () => new Response('{"error": "a reason"}', { status })))
    render(
      <MemoryRouter initialEntries={['/step-exercises/an-exercise']}>
        <Routes>
          <Route path="/step-exercises/:exerciseSlug" element={<StepBasedExercisePage />} />
        </Routes>
      </MemoryRouter>,
    )
    expect((await screen.findByRole('heading', { level: 1 })).textContent).toBe(heading)
    expect(screen.getByRole('alert').textContent).toBe(text)
    await waitFor(() => expect(document.title).toBe(`${heading} | Learning Studio`))
  })
})

import { beforeAll, afterEach, describe, expect, it, vi } from 'vitest'
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import FillBlankPuzzle from './FillBlankPuzzle'
import { api, executeCode } from '../../utils/api'
import { fromExercise, fromTapBuildBlock } from '../puzzle'

vi.mock('../../utils/api', () => ({ executeCode: vi.fn(), api: { post: vi.fn(() => Promise.resolve()) } }))
vi.mock('../../contexts/ThemeContext', () => ({ useTheme: () => ({ theme: 'frost', setTheme: () => {} }) }))
// The real robot needs WebGL; the chat button beside it is what these tests use.
vi.mock('../tutor', async (original) => ({
  ...(await original<typeof import('../tutor')>()),
  TutorAvatar: () => <div data-testid="robot" />,
}))
// The real parser, wrapped so a test can hand the page a puzzle with tap slots.
vi.mock('../puzzle', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../puzzle')>()
  return { ...actual, fromExercise: vi.fn(actual.fromExercise) }
})

beforeAll(() => {
  // CodeMirror measures text ranges, which jsdom does not lay out.
  const emptyRect = (): DOMRect => new DOMRect(0, 0, 0, 0)
  const emptyList = (): DOMRectList =>
    Object.assign([], { item: () => null }) as unknown as DOMRectList
  Range.prototype.getClientRects ??= emptyList
  Range.prototype.getBoundingClientRect ??= emptyRect
})

const HINT = 'Put the name in quotes.'

const exercise = (extra: Record<string, unknown> = {}) => ({
  id: 1,
  title: 'Greeting',
  description: '<p>Say hello.</p>',
  programming_language: 'python',
  template: 'name = {{BLANK_1}}\nprint(name)',
  solutions: { '1': '"Alice"' },
  progressiveHints: [
    { level: 1, type: 'conceptual', title: 'Strings', content: HINT, triggerAttempts: 1, triggerTime: 9999 },
  ],
  ...extra,
})

const type = (value: string, n = 1, of = 1) => {
  const field = screen.getByRole('textbox', { name: `Blank ${n} of ${of}` }) as HTMLInputElement
  field.value = value
  fireEvent.input(field)
}

const isOff = (target: HTMLElement) => target.getAttribute('aria-disabled') === 'true'
const button = (name: RegExp) => screen.getByRole('button', { name }) as HTMLButtonElement

describe('FillBlankPuzzle', () => {
  afterEach(() => vi.clearAllMocks())

  it('marks a different string wrong: any quoted string is no longer accepted', () => {
    const onValidate = vi.fn()
    render(<FillBlankPuzzle exerciseData={exercise()} onValidate={onValidate} />)
    type('"Bob"')
    fireEvent.click(button(/^check/i))
    expect(onValidate).toHaveBeenCalledWith({ '1': false }, { '1': '"Bob"' })
  })

  it('reports each blank and its answer on Check', () => {
    const onValidate = vi.fn()
    render(
      <FillBlankPuzzle
        exerciseData={exercise({ template: '{{BLANK_1}} = "Alice"', solutions: { '1': 'name' } })}
        onValidate={onValidate}
      />,
    )
    type('name')
    fireEvent.click(button(/^check/i))
    expect(onValidate).toHaveBeenCalledWith({ '1': true }, { '1': 'name' })
  })

  it.each(['"Alice"', '"Bob"'])('checks once for a held Enter in a blank holding %s', (answer) => {
    const onValidate = vi.fn()
    render(<FillBlankPuzzle exerciseData={exercise()} onValidate={onValidate} />)
    type(answer)
    const field = screen.getByRole('textbox', { name: 'Blank 1 of 1' })
    fireEvent.keyDown(field, { key: 'Enter' })
    fireEvent.keyDown(field, { key: 'Enter', repeat: true })
    fireEvent.keyDown(field, { key: 'Enter', repeat: true })
    expect(onValidate).toHaveBeenCalledTimes(1)
    expect(executeCode).not.toHaveBeenCalled()
  })

  it('runs the filled code only once every blank is correct', async () => {
    vi.mocked(executeCode).mockResolvedValue({ output: 'Alice\n', success: true })
    const onSubmit = vi.fn()
    render(<FillBlankPuzzle exerciseData={exercise()} onSubmit={onSubmit} />)
    expect(isOff(button(/^run/i))).toBe(true)

    type('"Bob"')
    fireEvent.click(button(/^check/i))
    expect(isOff(button(/^run/i))).toBe(true)

    type('"Alice"')
    fireEvent.click(button(/^check/i))
    expect(isOff(button(/^run/i))).toBe(false)

    fireEvent.click(button(/^run/i))
    await waitFor(() => expect(executeCode).toHaveBeenCalledWith('name = "Alice"\nprint(name)', 'python'))
    expect(await screen.findByText('Alice')).toBeTruthy()
    expect(onSubmit).toHaveBeenCalledWith(
      'name = "Alice"\nprint(name)', { output: 'Alice\n', success: true }, { '1': '"Alice"' },
    )
  })

  it('runs the answers as graded, without stray spaces', async () => {
    vi.mocked(executeCode).mockResolvedValue({ output: 'Ada\n', success: true })
    render(<FillBlankPuzzle exerciseData={exercise({ template: '{{BLANK_1}}("Ada")', solutions: { '1': 'print' } })} />)
    type(' print ')
    fireEvent.click(button(/^check/i))
    fireEvent.click(button(/^run/i))
    await waitFor(() => expect(executeCode).toHaveBeenCalledWith('print("Ada")', 'python'))
  })

  it('offers three generated hints, records them, and Check passes after the third', () => {
    render(<FillBlankPuzzle exerciseData={exercise()} hintTarget={{ pageId: 12, puzzleKey: '' }} />)
    fireEvent.click(button(/^Hint · 3 left/))
    expect(screen.getByRole('status').textContent).toContain('Line 1: a 7-character answer.')
    expect(screen.getByText('Hints take no points. The third shows the answer.')).toBeTruthy()
    fireEvent.click(button(/^Hint · 2 left/))
    const show = button(/^Show answer/)
    show.focus()
    fireEvent.click(show)
    expect(screen.queryByRole('button', { name: /^(Hint|Show answer)/ })).toBeNull()
    expect(document.activeElement).toBe(button(/^check/i))
    fireEvent.click(button(/^check/i))
    expect(screen.getByRole('status').textContent).toContain('All answers are correct!')
    expect(vi.mocked(api.post).mock.calls.map((c) => c[1])).toEqual(
      [1, 2, 3].map((level) => ({ page_id: 12, puzzle_key: '', level })),
    )
  })

  it('keeps its live region displayed while empty, so the first hint is announced', () => {
    render(<FillBlankPuzzle exerciseData={exercise()} />)
    expect(screen.getByRole('status').className).not.toMatch(/hidden/)
  })

  it('Start over does not give hints back', () => {
    render(<FillBlankPuzzle exerciseData={exercise()} />)
    fireEvent.click(button(/^Hint · 3 left/))
    type('"Bob"')
    fireEvent.click(button(/^start over/i))
    expect(button(/^Hint · 2 left/)).toBeTruthy()
  })

  it('Start over keeps focus on the card and says "Started over" until the next change', () => {
    render(<FillBlankPuzzle exerciseData={exercise()} />)
    type('"Bob"')
    const startOver = button(/^start over/i)
    startOver.focus()
    fireEvent.click(startOver)
    // No pieces on this card, so the card itself takes the focus.
    expect(document.activeElement).toBe(document.querySelector('.pz-puzzle'))
    expect(screen.getByRole('status').textContent).toContain('Started over')
    type('"A"')
    expect(screen.getByRole('status').textContent).not.toContain('Started over')
  })

  it('"Started over" shows in place of a hint already given', () => {
    render(<FillBlankPuzzle exerciseData={exercise()} />)
    fireEvent.click(button(/^Hint · 3 left/))
    type('"Bob"')
    fireEvent.click(button(/^start over/i))
    const status = screen.getByRole('status').textContent
    expect(status).toContain('Started over')
    expect(status).not.toContain(HINT)
  })

  it('has no footer Reset button of its own', () => {
    render(<FillBlankPuzzle exerciseData={exercise()} />)
    expect(screen.queryByRole('button', { name: /^reset/i })).toBeNull()
  })

  it('Start over restarts the timer', () => {
    // Only the clock and its interval, so nothing else waits on fake time.
    vi.useFakeTimers({ toFake: ['Date', 'setInterval', 'clearInterval'] })
    try {
      render(<FillBlankPuzzle exerciseData={exercise()} />)
      type('"Bob"')
      act(() => {
        vi.advanceTimersByTime(65_000)
      })
      expect(screen.getByRole('timer').getAttribute('aria-label')).toBe('Time elapsed: 01:05')
      fireEvent.click(button(/^start over/i))
      expect(screen.getByRole('timer').getAttribute('aria-label')).toBe('Time elapsed: 00:00')
    } finally {
      vi.useRealTimers()
    }
  })

  it('has Start over disabled once solved, so a finished run stays on screen', async () => {
    vi.mocked(executeCode).mockResolvedValue({ output: 'Alice\n', success: true })
    render(<FillBlankPuzzle exerciseData={exercise()} />)
    type('"Alice"')
    fireEvent.click(button(/^check/i))
    fireEvent.click(button(/^run/i))
    expect(await screen.findByText('Alice')).toBeTruthy()
    expect(button(/^start over/i).disabled).toBe(true)
  })

  it("no longer shows the author's levelled hint panel", () => {
    render(<FillBlankPuzzle exerciseData={exercise()} />)
    type('Alice')
    fireEvent.click(button(/^check/i))
    expect(screen.queryByText(HINT)).toBeNull()
    expect(screen.queryByRole('button', { name: /Get Next Hint/ })).toBeNull()
  })

  it('reads the language from `language` when the exercise has no programming_language', async () => {
    vi.mocked(executeCode).mockResolvedValue({ output: '', success: true })
    render(
      <FillBlankPuzzle
        exerciseData={exercise({ programming_language: undefined, language: 'javascript', template: 'let x = {{BLANK_1}}', solutions: { '1': '1' } })}
      />,
    )
    type('1')
    fireEvent.click(button(/^check/i))
    fireEvent.click(button(/^run/i))
    await waitFor(() => expect(executeCode).toHaveBeenCalledWith('let x = 1', 'javascript'))
  })

  it('keeps focus on Check and Run while they are off, and does nothing then', async () => {
    let finish: (value: object) => void = () => {}
    vi.mocked(executeCode).mockReturnValue(new Promise((resolve) => { finish = resolve }))
    const onValidate = vi.fn()
    render(<FillBlankPuzzle exerciseData={exercise()} onValidate={onValidate} />)
    const press = async (target: HTMLElement) => {
      target.focus()
      await userEvent.keyboard('{Enter}')
      expect(document.activeElement).toBe(target)
      expect(isOff(target)).toBe(true)
      expect((target as HTMLButtonElement).disabled).toBe(false)
    }
    await press(button(/^check/i))
    expect(onValidate).not.toHaveBeenCalled()
    await press(button(/^run/i))
    expect(executeCode).not.toHaveBeenCalled()
    type('"Alice"')
    await press(button(/^check/i))
    expect(onValidate).toHaveBeenCalledTimes(1)
    await press(button(/^run/i))
    const running = [...document.querySelectorAll('[aria-live="polite"].sr-only')].filter((r) => r.textContent)
    expect(running.map((r) => r.textContent)).toEqual(['Running…'])
    await press(button(/^run/i))
    expect(executeCode).toHaveBeenCalledTimes(1)
    await act(async () => finish({ output: 'Alice', success: true }))
    expect(running[0].textContent).toBe('')
    expect(document.activeElement).toBe(button(/^run/i))
    expect(isOff(button(/^run/i))).toBe(false)
  })

  it('says in text that a run failed, and wraps a long line of output', async () => {
    vi.mocked(executeCode).mockResolvedValue({ output: 'x'.repeat(500), success: false })
    render(<FillBlankPuzzle exerciseData={exercise()} />)
    type('"Alice"')
    fireEvent.click(button(/^check/i))
    fireEvent.click(button(/^run/i))
    expect(await screen.findByRole('heading', { name: 'Output (the run failed):' })).toBeTruthy()
    expect(screen.getByText('x'.repeat(500)).className).toContain('wrap-anywhere')
  })

  it('drops a run that finishes after the exercise has gone', async () => {
    let finish: (value: object) => void = () => {}
    vi.mocked(executeCode).mockReturnValue(new Promise((resolve) => { finish = resolve }))
    const onSubmit = vi.fn()
    const { unmount } = render(<FillBlankPuzzle exerciseData={exercise()} onSubmit={onSubmit} />)
    type('"Alice"')
    fireEvent.click(button(/^check/i))
    fireEvent.click(button(/^run/i))
    unmount()
    finish({ output: 'Alice\n', success: true })
    await new Promise((r) => setTimeout(r, 0))
    expect(onSubmit).not.toHaveBeenCalled()
  })

  it.each([
    ['page', { id: 2 }, { pageId: 2, puzzleKey: '' }],
    ['id, with no hint target', { id: 2 }, undefined],
  ])('starts another exercise with the same content afresh, told apart by %s', async (_, extra, target) => {
    vi.mocked(executeCode).mockResolvedValue({ output: 'Alice', success: true })
    const first = target && { pageId: 1, puzzleKey: '' }
    const { rerender } = render(<FillBlankPuzzle exerciseData={exercise()} hintTarget={first} />)
    const allHints = button(/hint/i).textContent
    fireEvent.click(button(/hint/i))
    expect(button(/hint/i).textContent).not.toBe(allHints)
    type('"Alice"')
    fireEvent.click(button(/^check/i))
    fireEvent.click(button(/^run/i))
    await screen.findByText('Output:')
    // The same exercise, sent again, keeps everything.
    rerender(<FillBlankPuzzle exerciseData={exercise()} hintTarget={first} />)
    expect(screen.getByText('Output:')).toBeTruthy()

    rerender(<FillBlankPuzzle exerciseData={exercise(extra)} hintTarget={target} />)
    expect((screen.getByRole('textbox', { name: 'Blank 1 of 1' }) as HTMLInputElement).value).toBe('')
    expect(screen.queryByText('Output:')).toBeNull()
    expect(screen.queryByText(/all answers are correct/i)).toBeNull()
    expect(isOff(button(/^run/i))).toBe(true)
    expect(button(/hint/i).textContent).toBe(allHints)
  })

  it('refuses a template with a placeholder that is not a blank, so it can never be run', () => {
    render(<FillBlankPuzzle exerciseData={exercise({ template: 'name = {{BLANK_1}}\nprint({{SLOT_1}})' })} />)
    expect(screen.getByRole('alert').textContent).toContain('{{SLOT_1}} in its code is not one of its blanks')
    expect(screen.queryByRole('button', { name: /^(check|run)/i })).toBeNull()
  })

  it('asks the server to run the exercise in its own language, even one the editor does not colour', async () => {
    vi.mocked(executeCode).mockResolvedValue({ output: '', success: false, error: 'Unsupported language' })
    render(<FillBlankPuzzle exerciseData={exercise({ programming_language: 'sql', template: 'SELECT {{BLANK_1}};', solutions: { '1': '1' } })} />)
    type('1')
    fireEvent.click(button(/^check/i))
    fireEvent.click(button(/^run/i))
    await waitFor(() => expect(executeCode).toHaveBeenCalledWith('SELECT 1;', 'sql'))
  })

  it('exercise page shows the live preview for an HTML puzzle', () => {
    render(
      <FillBlankPuzzle
        exerciseData={exercise({ programming_language: 'html', template: '<h1>{{BLANK_1}}</h1>', solutions: { '1': 'Menu' } })}
      />,
    )
    const frame = document.querySelector('iframe')!
    expect(frame.getAttribute('sandbox')).toBe('')
    expect(frame.getAttribute('srcdoc')).toContain('<h1></h1>')
    type('Menu')
    expect(frame.getAttribute('srcdoc')).toContain('<h1>Menu</h1>')
  })

  it.each([
    ['html', '<h1>{{BLANK_1}}</h1>', 'Menu', '<h1>Menu</h1>'],
    ['css', 'h1 { color: {{BLANK_1}}; }', 'red', 'h1 { color: red; }'],
  ])('has no Run for %s, before or after Check, and shows the result', (language, template, answer, filled) => {
    const onValidate = vi.fn()
    render(
      <FillBlankPuzzle
        exerciseData={exercise({ programming_language: language, template, solutions: { '1': answer } })}
        onValidate={onValidate}
      />,
    )
    expect(screen.queryByRole('button', { name: /^run/i })).toBeNull()
    type(answer)
    fireEvent.click(button(/^check/i))
    expect(onValidate).toHaveBeenCalledWith({ '1': true }, { '1': answer })
    expect(screen.queryByRole('button', { name: /^run/i })).toBeNull()
    // Nor does the solved line send the learner to a button that is not there.
    expect(screen.getByRole('status').textContent).toBe('All answers are correct!')
    const frame = screen.getByTitle(`Result of your ${language.toUpperCase()}`)
    expect(frame.getAttribute('sandbox')).toBe('')
    expect(frame.getAttribute('srcdoc')).toContain(filled)
  })

  it('has Run for Python, and the solved line points to it', async () => {
    vi.mocked(executeCode).mockResolvedValue({ output: 'Alice\n', success: true })
    render(<FillBlankPuzzle exerciseData={exercise()} />)
    type('"Alice"')
    fireEvent.click(button(/^check/i))
    expect(screen.getByRole('status').textContent).toBe(
      'All answers are correct! Run the code to see what it does.',
    )
    fireEvent.click(button(/^run code$/i))
    expect(await screen.findByText('Alice')).toBeTruthy()
  })

  describe('says the result of a run to a screen reader', () => {
    /** Solves the exercise and gives its two live regions: the one for checking, and the one for runs. */
    const solve = () => {
      render(<FillBlankPuzzle exerciseData={exercise()} />)
      const runRegion = document.querySelector('[role="status"] + [aria-live="polite"]')!
      expect(runRegion.textContent).toBe('')
      type('"Alice"')
      fireEvent.click(button(/^check/i))
      expect(runRegion.textContent).toBe('')
      return { runRegion, checkRegion: screen.getByRole('status') }
    }

    /** Runs the code with a reply that waits, and checks nothing is said until it comes. */
    const runWith = async (region: Element, reply: object) => {
      let finish: (value: object) => void = () => {}
      vi.mocked(executeCode).mockReturnValueOnce(new Promise((resolve) => { finish = resolve }))
      fireEvent.click(button(/^run/i))
      expect(region.textContent).toBe('')
      await act(async () => finish(reply))
    }

    const traceback = 'Alice\nTraceback (most recent call last):\n  File "main.py", line 2\nNameError: name \'x\' is not defined\n'

    it.each([
      ['output', { output: 'Alice\n', success: true }, 'Run finished. Output: Alice'],
      ['no output', { output: '', success: true }, 'Run finished. No output.'],
      ['a traceback', { output: traceback, success: false }, "Run failed. NameError: name 'x' is not defined"],
      ['an error message of two lines', { output: 'Traceback (most recent call last):\n  File "main.py", line 1, in <module>\n    check()\nValueError: Bad age:\n-5\n', success: false }, 'Run failed. ValueError: Bad age:\n-5'],
      ['a syntax error', { output: '  File "main.py", line 1\n    print(\n         ^\nSyntaxError: \'(\' was never closed\n', success: false }, "Run failed. SyntaxError: '(' was never closed"],
      ['an error from the server', { output: '', success: false, error: 'Please log in to run code.' }, 'Run failed. Please log in to run code.'],
      ['a failure that says nothing', { output: '', success: false }, 'Run failed. No output.'],
    ])('with %s', async (_, reply, said) => {
      const { runRegion, checkRegion } = solve()
      const checked = checkRegion.textContent
      const heard: string[] = []
      const observer = new MutationObserver(() => heard.push(runRegion.textContent ?? ''))
      observer.observe(runRegion, { childList: true, characterData: true, subtree: true })
      await runWith(runRegion, reply)
      expect(runRegion.textContent).toBe(said)
      expect(heard).toEqual([said])
      observer.disconnect()
      // The region for checking has nothing new to say.
      expect(checkRegion.textContent).toBe(checked)
      expect(checkRegion.isConnected && runRegion.isConnected).toBe(true)
    })

    it('again for a second run with the same output', async () => {
      const { runRegion } = solve()
      await runWith(runRegion, { output: 'Alice', success: true })
      // runWith checks that the region empties before the second result.
      await runWith(runRegion, { output: 'Alice', success: true })
      expect(runRegion.textContent).toBe('Run finished. Output: Alice')
    })

    it('without reading out a long output in full', async () => {
      const { runRegion } = solve()
      await runWith(runRegion, { output: 'spam '.repeat(1000), success: true })
      expect(runRegion.textContent).toMatch(/^Run finished\. Output: spam .*… The rest is under Output\.$/)
      expect(runRegion.textContent!.length).toBeLessThan(300)
    })
  })

  it('says so when the exercise data cannot be read', () => {
    render(<FillBlankPuzzle exerciseData={exercise({ solutions: {} })} />)
    expect(screen.getByRole('alert').textContent).toMatch(/can't be shown/i)
  })
})

describe('FillBlankPuzzle that cannot be shown', () => {
  it.each([
    ['a blank without an answer', { solutions: {} }, "This puzzle can't be shown: BLANK_1 has no answer."],
    ['no blanks', { template: 'print(1)' }, "This exercise can't be shown: This puzzle has no blanks."],
  ])('says so once, with the reason: %s', (_, data, message) => {
    render(<FillBlankPuzzle exerciseData={exercise(data)} />)
    expect(screen.getByRole('alert').textContent).toBe(message)
  })
})

describe('FillBlankPuzzle shortcuts', () => {
  it('number keys place pieces and the key legend shows', async () => {
    const actual = (await vi.importActual<typeof import('../puzzle')>('../puzzle')).fromExercise
    // No exercise data makes slots today; a future one gets the keys with no extra work.
    vi.mocked(fromExercise).mockImplementation(() =>
      fromTapBuildBlock({ template: 'print({{SLOT_1}})', solutions: { '1': ['name'] }, distractors: ['age'] }),
    )
    try {
      render(<FillBlankPuzzle exerciseData={exercise()} />)
      expect(document.querySelector('.pz-keys')?.textContent).toMatch(/^Press 1 to 2/)
      fireEvent.keyDown(window, { key: '1' })
      expect(document.querySelectorAll('.pz-token-used').length).toBe(1)
    } finally {
      vi.mocked(fromExercise).mockImplementation(actual)
    }
  })

  it('H asks for one hint, not two', () => {
    render(<FillBlankPuzzle exerciseData={exercise()} />)
    fireEvent.keyDown(window, { key: 'h' })
    expect(button(/^Hint · 2 left/)).toBeTruthy()
  })

  it('shows the tutor when given a target', () => {
    render(<FillBlankPuzzle exerciseData={exercise()} tutor={{ pageId: 5, cardKey: '', costsPoints: false }} />)
    expect(screen.getByRole('button', { name: 'Ask the tutor' })).toBeTruthy()
    expect(screen.getByTestId('robot')).toBeTruthy()
  })

  // The column layout itself is container-query CSS (step-player.css), which jsdom does not lay out.
  it('marks the exercise while the tutor chat is open, so the chat can take its own column', () => {
    const { container } = render(
      <FillBlankPuzzle exerciseData={exercise()} tutor={{ pageId: 5, cardKey: '', costsPoints: false }} />,
    )
    const layout = container.querySelector('.fb-layout')!
    expect(layout.classList.contains('fb-chat-open')).toBe(false)
    fireEvent.click(screen.getByRole('button', { name: 'Ask the tutor' }))
    expect(layout.classList.contains('fb-chat-open')).toBe(true)
    fireEvent.click(screen.getByRole('button', { name: 'Close the tutor chat' }))
    expect(layout.classList.contains('fb-chat-open')).toBe(false)
  })

  it('no tutor without a target', () => {
    render(<FillBlankPuzzle exerciseData={exercise()} />)
    expect(screen.queryByRole('button', { name: 'Ask the tutor' })).toBeNull()
    expect(screen.queryByTestId('robot')).toBeNull()
  })

  it("in hint mode, the panel walks the exercise's own hints, one sequence with its Hint button", () => {
    render(
      <FillBlankPuzzle
        exerciseData={exercise()}
        tutor={{ pageId: 5, cardKey: '', costsPoints: false, mode: 'scripted' }}
      />,
    )
    fireEvent.click(screen.getByRole('button', { name: 'Hints' }))
    const panel = screen.getByRole('dialog', { name: 'Hints' })
    const hint = panel.querySelector<HTMLButtonElement>('.sp-chat-hint')!
    expect(hint.textContent).toBe('Hint · 3 left')
    fireEvent.click(hint)
    expect(screen.getByRole('log').querySelectorAll('.sp-chat-tutor')).toHaveLength(1)
    // The row's own Hint button counted it: both now offer the second hint.
    expect(screen.getAllByRole('button', { name: /^Hint · 2 left/ })).toHaveLength(2)
    expect(hint.textContent).toBe('Hint · 2 left')
  })

  it('speaks a hint once: its own live region stays quiet while the hints panel is open', () => {
    render(
      <FillBlankPuzzle
        exerciseData={exercise()}
        tutor={{ pageId: 5, cardKey: '', costsPoints: false, mode: 'scripted' }}
      />,
    )
    fireEvent.click(screen.getByRole('button', { name: 'Hints' }))
    fireEvent.click(screen.getByRole('dialog', { name: 'Hints' }).querySelector<HTMLButtonElement>('.sp-chat-hint')!)
    const said = screen.getByRole('log').querySelector('.sp-chat-tutor')?.textContent?.replace('Tutor: ', '') ?? ''
    expect(said).not.toBe('')
    const region = document.querySelector('.p-4 + [role="status"]')
    expect(region?.textContent).not.toContain(said)
    // Closed, the row's region says it again for the next hint.
    fireEvent.click(screen.getByRole('button', { name: 'Close hints' }))
    expect(region?.textContent).toContain(said)
  })

  it('has no unnamed button (the old floating assistant is gone)', () => {
    render(<FillBlankPuzzle exerciseData={exercise()} tutor={{ pageId: 5, cardKey: '', costsPoints: false }} />)
    for (const each of screen.getAllByRole('button')) {
      expect(each.textContent?.trim() || each.getAttribute('aria-label')).toBeTruthy()
    }
    expect(screen.queryByText('AI Assistant')).toBeNull()
  })
})

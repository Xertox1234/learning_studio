import { beforeAll, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'
import StepPlayer from './StepPlayer'
import { lessonCards, type LessonBlock } from './lessonCards'

beforeAll(() => {
  const emptyRect = (): DOMRect => new DOMRect(0, 0, 0, 0)
  const emptyList = (): DOMRectList =>
    Object.assign([], { item: () => null }) as unknown as DOMRectList
  Range.prototype.getClientRects ??= emptyList
  Range.prototype.getBoundingClientRect ??= emptyRect
})

const blocks: LessonBlock[] = [
  { type: 'text', value: '<p>Functions start with def.</p>' },
  {
    type: 'quiz',
    value: {
      question: 'Which keyword defines a function?',
      options: ['function', 'def'],
      correct_answer: 1,
      explanation: '<p><code>def</code> is short for define.</p><img src=x onerror="alert(1)">',
    },
  },
  {
    type: 'fill_blank_code',
    value: {
      title: 'Greet',
      template: 'def greet(name):\n    return {{BLANK_1}}',
      solutions: { '1': 'name' },
      ai_hints: { '1': '`name` is the parameter.' },
    },
  },
]

const renderReading = (bs: LessonBlock[]) => (
  <div data-testid="reading">{bs.map((b) => String(b.value)).join(' ')}</div>
)

function player(bs: LessonBlock[], onExit = () => {}, onComplete?: () => void) {
  return render(
    <StepPlayer cards={lessonCards(bs)} renderReading={renderReading} onExit={onExit} onComplete={onComplete} />,
  )
}

const progress = () => screen.getByRole('progressbar', { name: 'Lesson progress' })
const button = (name: string | RegExp) => screen.getByRole('button', { name })

describe('StepPlayer', () => {
  it('walks through reading, quiz and puzzle cards', () => {
    const onComplete = vi.fn()
    const onExit = vi.fn()
    player(blocks, onExit, onComplete)

    expect(screen.getByTestId('reading').textContent).toContain('Functions start with def.')
    expect(progress().getAttribute('aria-valuenow')).toBe('0')
    fireEvent.click(button(/^Continue/))

    // Quiz: wrong, then right.
    expect(progress().getAttribute('aria-valuenow')).toBe('1')
    expect(button(/^Check/).hasAttribute('disabled')).toBe(true)
    fireEvent.click(screen.getByRole('radio', { name: /function/ }))
    fireEvent.click(button(/^Check/))
    expect(screen.getByText('Not quite')).toBeTruthy()
    fireEvent.click(screen.getByRole('radio', { name: /def/ }))
    fireEvent.click(button(/^Check/))
    expect(screen.getByText('Correct')).toBeTruthy()
    expect(screen.getByText(/is short for define/)).toBeTruthy()
    // The rich-text explanation is sanitised.
    expect(document.querySelector('img[onerror]')).toBeNull()
    fireEvent.click(button(/^Continue/))

    // Puzzle: Check waits for the blank.
    expect(progress().getAttribute('aria-valuenow')).toBe('2')
    expect(screen.getByRole('heading', { name: 'Greet' })).toBeTruthy()
    expect(button(/^Check/).hasAttribute('disabled')).toBe(true)
    fireEvent.input(screen.getByRole('textbox', { name: 'Blank 1 of 1' }), { target: { value: 'name' } })
    expect(button(/^Check/).hasAttribute('disabled')).toBe(false)
    fireEvent.click(button(/^Check/))
    expect(screen.getByText('Correct')).toBeTruthy()
    fireEvent.click(button(/^Continue/))

    // Completion.
    expect(screen.getByRole('heading', { name: 'Lesson complete' })).toBeTruthy()
    expect(onComplete).toHaveBeenCalledTimes(1)
    fireEvent.click(button('Back to the course'))
    expect(onExit).toHaveBeenCalledTimes(1)
  })

  it('chooses a quiz option with a digit key and runs the primary with Mod+Enter', () => {
    player([blocks[1]])
    fireEvent.keyDown(window, { key: '2' })
    expect(screen.getByRole('radio', { name: /def/ }).getAttribute('aria-checked')).toBe('true')
    fireEvent.keyDown(window, { key: 'Enter', ctrlKey: true })
    expect(screen.getByText('Correct')).toBeTruthy()
  })

  it('shows a notice for an empty lesson', () => {
    player([])
    expect(screen.getByText('This lesson has no content yet.')).toBeTruthy()
  })

  it('shows a broken puzzle’s error and lets the learner continue', () => {
    player([{ type: 'fill_blank_code', value: { template: '{{BLANK_1}}', solutions: {} } }])
    expect(screen.getByText("This puzzle can't be shown: BLANK_1 has no answer.")).toBeTruthy()
    const next = button(/^Continue/)
    expect(next.hasAttribute('disabled')).toBe(false)
    fireEvent.click(next)
    expect(screen.getByRole('heading', { name: 'Lesson complete' })).toBeTruthy()
  })
})

import { describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { ComponentType } from 'react'
import MultipleChoiceQuizJs from './MultipleChoiceQuiz'

// An untyped JavaScript component: state the props these tests pass.
const MultipleChoiceQuiz = MultipleChoiceQuizJs as unknown as ComponentType<{
  quizData: unknown
  onSubmit?: (result: unknown) => void
}>

const sum = { id: 1, question: 'What is 1 + 1?', options: ['1', '2'], correct: 1, explanation: 'Count.' }
const colour = { id: 2, question: 'Sky colour?', options: ['blue', 'red'], correct: 0 }

const submit = () => screen.getByRole('button', { name: 'Submit Quiz' }) as HTMLButtonElement
const isOff = (button: HTMLElement) => button.getAttribute('aria-disabled') === 'true'
const pick = (name: string) => fireEvent.click(screen.getByRole('radio', { name }))

describe('MultipleChoiceQuiz', () => {
  it('scores the answers once every question has one, and starts again on Retry', () => {
    const onSubmit = vi.fn()
    render(<MultipleChoiceQuiz quizData={{ questions: [sum, colour] }} onSubmit={onSubmit} />)
    expect(isOff(submit())).toBe(true)
    pick('1')
    expect(isOff(submit())).toBe(true)
    pick('blue')
    fireEvent.click(submit())
    expect(onSubmit).toHaveBeenCalledWith({
      answers: { 1: 0, 2: 0 },
      results: { 1: false, 2: true },
      score: 50,
      correctCount: 1,
      totalQuestions: 2,
    })
    expect(screen.getByText('50%')).toBeTruthy()
    expect(screen.getByText('Count.')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Retry Quiz' }))
    expect(isOff(submit())).toBe(true)
  })

  it('reads a right answer stored as text', () => {
    const onSubmit = vi.fn()
    render(<MultipleChoiceQuiz quizData={{ questions: [{ ...sum, correct: '1' }] }} onSubmit={onSubmit} />)
    pick('2')
    fireEvent.click(submit())
    expect(onSubmit).toHaveBeenCalledWith(expect.objectContaining({ score: 100 }))
  })

  it.each([
    ['no data', null],
    ['no questions', {}],
    ['an empty list', { questions: [] }],
    ['questions that are not a list', { questions: { id: 1 } }],
    ['only questions that cannot be answered', { questions: [{ ...sum, options: undefined }] }],
  ])('says so and offers no Submit with %s', (_, quizData) => {
    const onSubmit = vi.fn()
    render(<MultipleChoiceQuiz quizData={quizData} onSubmit={onSubmit} />)
    expect(screen.getByRole('alert').textContent).toContain("This quiz can't be shown")
    expect(screen.queryByRole('button')).toBeNull()
    expect(onSubmit).not.toHaveBeenCalled()
  })

  it.each([
    ['missing options', { ...colour, options: undefined }],
    ['options that are not text', { ...colour, options: [{ text: 'blue' }, 'red'] }],
    ['no right answer', { ...colour, correct: undefined }],
    ['a right answer that is not a number', { ...colour, correct: 'blue' }],
    ['a right answer past the last option', { ...colour, correct: 2 }],
    ['a negative right answer', { ...colour, correct: -1 }],
    ['no question text', { ...colour, question: undefined }],
    ['nothing in it', null],
  ])('leaves out a question with %s and scores the rest', (_, broken) => {
    const onSubmit = vi.fn()
    render(<MultipleChoiceQuiz quizData={{ questions: [broken, sum] }} onSubmit={onSubmit} />)
    expect(screen.getByText("1 question can't be shown and doesn't count.")).toBeTruthy()
    pick('2')
    fireEvent.click(submit())
    expect(onSubmit).toHaveBeenCalledWith(expect.objectContaining({ score: 100, totalQuestions: 1 }))
  })

  it('never makes up an id that a question already has', () => {
    const questions = [{ ...sum, id: 'question-1' }, { ...colour, id: undefined }]
    render(<MultipleChoiceQuiz quizData={{ questions }} />)
    pick('2')
    expect(isOff(submit())).toBe(true)
    pick('blue')
    expect((screen.getByRole('radio', { name: '2' }) as HTMLInputElement).checked).toBe(true)
    expect(isOff(submit())).toBe(false)
  })

  it('keeps answers apart when questions have no id or share one', () => {
    const onSubmit = vi.fn()
    const questions = [{ ...sum, id: undefined }, { ...colour, id: undefined }, { ...sum, id: 5, options: ['3', '4'] }, { ...colour, id: 5, options: ['up', 'down'] }]
    render(<MultipleChoiceQuiz quizData={{ questions }} onSubmit={onSubmit} />)
    for (const name of ['2', 'blue', '4']) pick(name)
    expect(isOff(submit())).toBe(true)
    pick('up')
    fireEvent.click(submit())
    expect(onSubmit).toHaveBeenCalledWith(expect.objectContaining({ score: 100, totalQuestions: 4 }))
  })

  it("groups each question's options under the question's text", () => {
    render(<MultipleChoiceQuiz quizData={{ questions: [sum, { ...colour, id: 'sky colour' }] }} />)
    expect(screen.getAllByRole('radiogroup')).toHaveLength(2)
    const sky = within(screen.getByRole('radiogroup', { name: 'Sky colour?' }))
    expect(sky.getAllByRole('radio').map((r) => (r as HTMLInputElement).labels?.[0].textContent)).toEqual(['blue', 'red'])
  })

  it('announces the score in a live region that was there before Submit', () => {
    render(<MultipleChoiceQuiz quizData={{ questions: [sum, colour] }} />)
    const region = screen.getByRole('status')
    expect(region.textContent).toBe('')
    pick('1')
    expect(region.textContent).toBe('')
    pick('blue')
    expect(region.textContent).toBe('All questions answered. Ready to submit!')
    fireEvent.click(submit())
    expect(screen.getByRole('status')).toBe(region)
    expect(region.textContent).toBe('You scored 50%: 1 of 2 correct.')
    fireEvent.click(screen.getByRole('button', { name: 'Retry Quiz' }))
    expect(region.textContent).toBe('')
  })

  it('keeps focus on its button through Submit and Retry, and ignores it while it is off', async () => {
    const onSubmit = vi.fn()
    render(<MultipleChoiceQuiz quizData={{ questions: [sum] }} onSubmit={onSubmit} />)
    submit().focus()
    await userEvent.keyboard('{Enter}')
    expect(onSubmit).not.toHaveBeenCalled()
    pick('2')
    submit().focus()
    await userEvent.keyboard('{Enter}')
    expect(onSubmit).toHaveBeenCalledTimes(1)
    const retry = screen.getByRole('button', { name: 'Retry Quiz' })
    expect(document.activeElement).toBe(retry)
    await userEvent.keyboard('{Enter}')
    expect(document.activeElement).toBe(submit())
    expect(submit().disabled).toBe(false)
    expect(isOff(submit())).toBe(true)
  })

  it('does not throw the result away on a double click or a held Enter', () => {
    render(<MultipleChoiceQuiz quizData={{ questions: [sum] }} />)
    pick('2')
    fireEvent.click(submit(), { detail: 1 })
    fireEvent.click(screen.getByRole('button', { name: 'Retry Quiz' }), { detail: 2 })
    expect(screen.getByText('100%')).toBeTruthy()
    // Cancelled: the browser makes no click of a repeat.
    expect(fireEvent.keyDown(screen.getByRole('button', { name: 'Retry Quiz' }), { key: 'Enter', repeat: true })).toBe(false)
  })

  it('says in text which options are right and which answer was wrong', () => {
    const three = { ...colour, options: ['blue', 'red', 'green'] }
    render(<MultipleChoiceQuiz quizData={{ questions: [sum, three] }} />)
    const names = () => screen.getAllByRole('radio').map((r) => (r as HTMLInputElement).labels?.[0].textContent)
    pick('1')
    pick('blue')
    expect(names()).toEqual(['1', '2', 'blue', 'red', 'green'])
    fireEvent.click(submit())
    expect(names()).toEqual(['1 (your answer, wrong)', '2 (right answer)', 'blue (your answer, right)', 'red', 'green'])
    // The words are part of the name a screen reader gives the option.
    expect(screen.getByRole('radio', { name: '1 (your answer, wrong)' })).toBeTruthy()
  })
})

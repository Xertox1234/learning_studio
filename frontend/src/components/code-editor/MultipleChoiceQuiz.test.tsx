import { describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'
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
const pick = (name: string) => fireEvent.click(screen.getByRole('radio', { name }))

describe('MultipleChoiceQuiz', () => {
  it('scores the answers once every question has one, and starts again on Retry', () => {
    const onSubmit = vi.fn()
    render(<MultipleChoiceQuiz quizData={{ questions: [sum, colour] }} onSubmit={onSubmit} />)
    expect(submit().disabled).toBe(true)
    pick('1')
    expect(submit().disabled).toBe(true)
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
    expect(submit().disabled).toBe(true)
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
    expect(submit().disabled).toBe(true)
    pick('blue')
    expect((screen.getByRole('radio', { name: '2' }) as HTMLInputElement).checked).toBe(true)
    expect(submit().disabled).toBe(false)
  })

  it('keeps answers apart when questions have no id or share one', () => {
    const onSubmit = vi.fn()
    const questions = [{ ...sum, id: undefined }, { ...colour, id: undefined }, { ...sum, id: 5, options: ['3', '4'] }, { ...colour, id: 5, options: ['up', 'down'] }]
    render(<MultipleChoiceQuiz quizData={{ questions }} onSubmit={onSubmit} />)
    for (const name of ['2', 'blue', '4']) pick(name)
    expect(submit().disabled).toBe(true)
    pick('up')
    fireEvent.click(submit())
    expect(onSubmit).toHaveBeenCalledWith(expect.objectContaining({ score: 100, totalQuestions: 4 }))
  })
})

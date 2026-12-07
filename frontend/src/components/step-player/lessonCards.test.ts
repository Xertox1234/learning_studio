import { describe, expect, it } from 'vitest'
import { lessonCards, type LessonBlock } from './lessonCards'

const text = (v = 'Some text'): LessonBlock => ({ type: 'text', value: `<p>${v}</p>` })
const heading = (v = 'A heading'): LessonBlock => ({ type: 'heading', value: v })
const quiz: LessonBlock = { type: 'quiz', value: { question: 'Q?', options: ['a', 'b'], correct_answer: 1 } }
const code: LessonBlock = { type: 'code_example', value: { code: 'print(1)' } }

const shape = (blocks: LessonBlock[]) =>
  lessonCards(blocks).map((c) => (c.kind === 'reading' ? `reading(${c.blocks.length})` : c.kind))

describe('lessonCards', () => {
  it('groups reading blocks and gives a quiz its own card', () => {
    expect(shape([text(), code, quiz, text()])).toEqual(['reading(2)', 'quiz', 'reading(1)'])
  })

  it('starts a new reading card at a heading', () => {
    expect(shape([text(), heading(), text()])).toEqual(['reading(1)', 'reading(2)'])
  })

  it('does not leave an empty card before a leading heading', () => {
    expect(shape([heading(), text(), quiz, heading(), text()])).toEqual([
      'reading(2)',
      'quiz',
      'reading(2)',
    ])
  })

  // Review Focus 5
  it('returns no cards for an empty lesson', () => {
    expect(lessonCards([])).toEqual([])
  })

  it('parses each puzzle block into its own card with its title', () => {
    const cards = lessonCards([
      { type: 'fill_blank_code', value: { title: 'Greet', template: 'x = {{BLANK_1}}', solutions: { '1': 'a' } } },
      {
        type: 'multiple_choice_code',
        value: { template: '{{CHOICE_1}}', choices: { '1': ['a', 'b'] }, solutions: { '1': 'a' } },
      },
      { type: 'tap_build_code', value: { template: '{{SLOT_1}}', solutions: { '1': ['a'] }, distractors: [] } },
    ])
    expect(cards.map((c) => c.kind)).toEqual(['puzzle', 'puzzle', 'puzzle'])
    const [first, second] = cards
    if (first.kind !== 'puzzle' || second.kind !== 'puzzle') throw new Error('expected puzzles')
    expect(first.parsed.ok).toBe(true)
    expect(first.title).toBe('Greet')
    expect(second.title).toBe('')
  })

  it('keeps a broken puzzle as a card whose parse failed', () => {
    const [card] = lessonCards([
      { type: 'fill_blank_code', value: { template: '{{BLANK_1}}', solutions: {} } },
    ])
    if (card.kind !== 'puzzle') throw new Error('expected a puzzle card')
    expect(card.parsed).toEqual({ ok: false, error: "This puzzle can't be shown: BLANK_1 has no answer." })
  })

  it('treats a puzzle block with no value as a failed parse, not a crash', () => {
    const [card] = lessonCards([{ type: 'tap_build_code', value: null }])
    if (card.kind !== 'puzzle') throw new Error('expected a puzzle card')
    expect(card.parsed).toEqual({ ok: false, error: 'This puzzle has no blanks.' })
  })

  // A quiz no option can pass would leave the learner with no way on.
  it('turns a quiz whose answer is not one of its options into a broken card', () => {
    const quizWith = (value: unknown): LessonBlock => ({ type: 'quiz', value })
    const message = "This quiz can't be shown: its correct answer isn't one of its options."
    for (const value of [
      { question: 'Q?', options: [], correct_answer: 0 },
      { question: 'Q?', options: ['a', 'b'], correct_answer: 2 },
      { question: 'Q?', options: ['a', 'b'], correct_answer: -1 },
      { question: 'Q?', options: ['a', 'b'], correct_answer: '1' },
      { question: 'Q?', options: 'a,b', correct_answer: 0 },
      null,
    ]) {
      const block = quizWith(value)
      expect(lessonCards([block])).toEqual([{ kind: 'broken', error: message, block }])
    }
    expect(shape([quizWith({ question: 'Q?', options: ['a', 'b'], correct_answer: 0 })])).toEqual(['quiz'])
  })
})

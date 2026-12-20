import { describe, expect, it } from 'vitest'
import { cardTitle, hasStoredHints, lessonCards, type LessonBlock } from './lessonCards'

describe('hasStoredHints', () => {
  it('is true for a block that carries hints of its own, as an interactive exercise does', () => {
    expect(hasStoredHints({ type: 'interactive_exercise', value: { title: 'T', hints: ['One', 'Two'] } })).toBe(true)
  })

  it('is false for blocks without hints, or with only empty ones', () => {
    expect(hasStoredHints({ type: 'interactive_exercise', value: { title: 'T', hints: [] } })).toBe(false)
    expect(hasStoredHints({ type: 'interactive_exercise', value: { title: 'T', hints: ['', '  '] } })).toBe(false)
    expect(hasStoredHints({ type: 'text', value: '<p>Read</p>' })).toBe(false)
    expect(hasStoredHints({ type: 'quiz', value: { question: 'Q?', options: ['a'], correct_answer: 0 } })).toBe(false)
    expect(hasStoredHints({ type: 'code_example', value: { code: 'print(1)' } })).toBe(false)
    expect(hasStoredHints(undefined)).toBe(false)
  })

  it('follows the server: only an interactive exercise, and hints that are empty once tags are stripped', () => {
    expect(hasStoredHints({ type: 'interactive_exercise', value: { title: 'T', hints: ['<p></p>', '<p> </p>'] } })).toBe(
      false,
    )
    expect(hasStoredHints({ type: 'interactive_exercise', value: { title: 'T', hints: ['<p></p>', '<b>Two</b>'] } })).toBe(
      true,
    )
    // A block type the server reads no hints from.
    expect(hasStoredHints({ type: 'code_example', value: { code: 'x', hints: ['One'] } })).toBe(false)
  })
})

describe('cardTitle', () => {
  it("is a puzzle's title, or the heading a reading card opens with", () => {
    const [puzzle, reading, quizCard, plain] = lessonCards([
      {
        type: 'fill_blank_code',
        value: { title: 'Finish the greeting', template: 'print({{BLANK_1}})', solutions: { '1': 'x' } },
      },
      { type: 'heading', value: 'Loops' },
      { type: 'text', value: '<p>Read</p>' },
      { type: 'quiz', value: { question: 'Q?', options: ['a', 'b'], correct_answer: 1 } },
      { type: 'text', value: '<p>More</p>' },
    ])
    expect(cardTitle(puzzle)).toBe('Finish the greeting')
    expect(cardTitle(reading)).toBe('Loops')
    expect(cardTitle(quizCard)).toBe('')
    expect(cardTitle(plain)).toBe('')
    expect(cardTitle(undefined)).toBe('')
  })
})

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

describe('concept cards', () => {
  const concept: LessonBlock = {
    type: 'concept_card',
    id: 'c1',
    value: { title: ' Names ', intro: '', src: '/concept-frame/names/?v=1', transcript: ['One.', 'Two.'] },
  }

  it('is a card of its own between reading cards, and keeps its title', () => {
    const cards = lessonCards([
      { type: 'heading', value: 'Lists' },
      concept,
      { type: 'text', value: '<p>After</p>' },
    ])
    expect(cards.map((c) => c.kind)).toEqual(['reading', 'concept', 'reading'])
    expect(cardTitle(cards[1])).toBe('Names')
  })

  it('has stored hints when its transcript has a line, as the scripted tutor reads it', () => {
    expect(hasStoredHints(concept)).toBe(true)
    expect(hasStoredHints({ type: 'concept_card', value: { transcript: [' ', ''] } })).toBe(false)
    expect(hasStoredHints({ type: 'concept_card', value: {} })).toBe(false)
  })
})

// Split a lesson's StreamField blocks into step-player cards.
//
// Quiz and puzzle blocks are cards of their own. Every other block joins a
// reading card, and a heading starts a new one (unless the current card is
// still empty). A reading card is never empty.

import {
  fromFillBlankBlock,
  fromMultipleChoiceBlock,
  fromTapBuildBlock,
  type ParseResult,
} from '../puzzle'

export type LessonBlock = { type: string; value: unknown; id?: string }

export type LessonCard =
  | { kind: 'reading'; blocks: LessonBlock[] }
  | { kind: 'quiz'; block: LessonBlock }
  | { kind: 'puzzle'; block: LessonBlock; parsed: ParseResult; title: string }
  // A quiz no option can pass; the player shows the error and lets the learner on.
  | { kind: 'broken'; error: string; block?: LessonBlock }

type BlockValue = Record<string, unknown>

// The serializer sends these shapes; anything missing comes back as a parse error.
const PARSERS: Record<string, (v: BlockValue) => ParseResult> = {
  fill_blank_code: (v) => fromFillBlankBlock(v as unknown as Parameters<typeof fromFillBlankBlock>[0]),
  multiple_choice_code: (v) =>
    fromMultipleChoiceBlock(v as unknown as Parameters<typeof fromMultipleChoiceBlock>[0]),
  tap_build_code: (v) => fromTapBuildBlock(v as unknown as Parameters<typeof fromTapBuildBlock>[0]),
}

const BROKEN_QUIZ = "This quiz can't be shown: its correct answer isn't one of its options."

// A quiz is answerable when correct_answer indexes one of its options.
function isAnswerable(value: BlockValue): boolean {
  const { options, correct_answer: answer } = value
  return (
    Array.isArray(options) &&
    typeof answer === 'number' &&
    Number.isInteger(answer) &&
    answer >= 0 &&
    answer < options.length
  )
}

function valueOf(block: LessonBlock): BlockValue {
  return block.value && typeof block.value === 'object' ? (block.value as BlockValue) : {}
}

export function lessonCards(blocks: readonly LessonBlock[]): LessonCard[] {
  const cards: LessonCard[] = []
  let reading: LessonBlock[] = []

  const flush = (): void => {
    if (reading.length > 0) cards.push({ kind: 'reading', blocks: reading })
    reading = []
  }

  for (const block of blocks) {
    const parse = PARSERS[block.type]
    if (parse) {
      flush()
      const value = valueOf(block)
      cards.push({
        kind: 'puzzle',
        block,
        parsed: parse(value),
        title: typeof value.title === 'string' ? value.title : '',
      })
    } else if (block.type === 'quiz') {
      flush()
      cards.push(isAnswerable(valueOf(block)) ? { kind: 'quiz', block } : { kind: 'broken', error: BROKEN_QUIZ, block })
    } else {
      if (block.type === 'heading') flush()
      reading.push(block)
    }
  }
  flush()
  return cards
}

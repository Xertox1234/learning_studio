// Split a lesson's StreamField blocks into step-player cards.
//
// Quiz, puzzle and concept blocks are cards of their own. Every other block joins a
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
  // A Visualize explainer in a sandboxed frame; worth no points.
  | { kind: 'concept'; block: LessonBlock }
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

/** A hint's words without markup, as the server's `_plain` reads rich text. */
function plainText(hint: string): string {
  return hint.replace(/<[^>]*>/g, '').trim()
}

/**
 * The block carries hints that the server's hint tutor hands out. Same rule
 * as `_lesson_hints` in apps/api/services/scripted_tutor.py: only an
 * interactive exercise, and only hints with words left once the tags are
 * stripped. Read from the page data, so the panel knows before anyone presses.
 */
export function hasStoredHints(block: LessonBlock | undefined): boolean {
  // A concept card's hints are its transcript, a step at a time (`_lesson_hints`).
  if (block?.type === 'concept_card') {
    const { transcript } = valueOf(block)
    return Array.isArray(transcript) && transcript.some((line) => typeof line === 'string' && line.trim() !== '')
  }
  if (block?.type !== 'interactive_exercise') return false
  const { hints } = valueOf(block)
  return Array.isArray(hints) && hints.some((hint) => typeof hint === 'string' && plainText(hint) !== '')
}

/** A card's own title: a puzzle's or concept's, or the heading a reading card opens with. '' for none. */
export function cardTitle(card: LessonCard | undefined): string {
  if (card?.kind === 'puzzle') return card.title.trim()
  if (card?.kind === 'concept') {
    const { title } = valueOf(card.block)
    return typeof title === 'string' ? title.trim() : ''
  }
  if (card?.kind === 'reading') {
    const first = card.blocks[0]
    if (first?.type === 'heading' && typeof first.value === 'string') return first.value.trim()
  }
  return ''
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
    } else if (block.type === 'concept_card') {
      flush()
      cards.push({ kind: 'concept', block })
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

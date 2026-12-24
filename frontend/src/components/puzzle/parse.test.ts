import { describe, expect, it } from 'vitest'
import {
  fromExercise,
  fromFillBlankBlock,
  fromMultipleChoiceBlock,
  fromTapBuildBlock,
} from './parse'
import examples from './puzzle-examples.json'
import type { ParseResult, PuzzleSpec } from './types'

function spec(r: ParseResult): PuzzleSpec {
  if (!r.ok) throw new Error(`expected ok, got: ${r.error}`)
  return r.spec
}

function texts(s: PuzzleSpec): string[] {
  return s.tokens.map((t) => t.text).sort()
}

// The same examples are checked against the server's rules, in apps/blog/test_puzzle_rules.py
// and apps/blog/course_import/tests/test_files.py.
describe('the examples shared with the server', () => {
  type Parser = (fields: never) => ParseResult
  const parsers: Record<string, Parser[]> = {
    fill_blank_code: [fromFillBlankBlock, fromExercise],
    multiple_choice_code: [fromMultipleChoiceBlock],
    tap_build_code: [fromTapBuildBlock],
  }

  it.each(examples)('$name', ({ card_type, fields, shown }) => {
    expect(parsers[card_type]).toBeDefined()
    for (const parse of parsers[card_type]) expect(parse(fields as never).ok).toBe(shown)
  })
})

// The prototype's sample cards, rewritten into the block shapes.
const greet = {
  language: 'python',
  template: 'def greet(name):\n    return "Hello, " + {{BLANK_1}}\n\nprint(greet("Ada"))',
  solutions: { '1': 'name' },
  ai_hints: { '1': '`name` is the parameter.' },
}

const double = {
  language: 'python',
  template:
    '# Double a number\n{{CHOICE_1}} double(num):\n    result = num * 2\n    {{CHOICE_2}} result',
  choices: { '1': ['def', 'function', 'create'], '2': ['return', 'print', 'show'] },
  solutions: { '1': 'def', '2': 'return' },
  ai_explanations: { '1': '`def` starts a function.', '2': '`return` hands back the result.' },
}

const loop = {
  language: 'python',
  template: 'for {{SLOT_1}}:\n    print(i)',
  solutions: { '1': ['i', ' in ', 'range(3)'] },
  distractors: [' of ', 'range(2)'],
  explanation: '`for i in range(3)` gives 0, 1 and 2.',
}

describe('fromFillBlankBlock', () => {
  it('builds one text blank per placeholder', () => {
    const s = spec(fromFillBlankBlock(greet))
    expect(s.language).toBe('python')
    expect(s.blanks).toEqual([{ id: 'BLANK_1', kind: 'text', size: 4, position: 1 }])
    expect(s.expected.BLANK_1).toEqual({ kind: 'text', accepted: ['name'] })
    expect(s.tokens).toEqual([])
    expect(s.explanation).toBe('`name` is the parameter.')
  })

  it('accepts alternatives and sizes the field to the longest answer', () => {
    const s = spec(
      fromFillBlankBlock({
        template: 'x = {{BLANK_1}}',
        solutions: { '1': 'a' },
        alternative_solutions: { '1': ['first_value', 'b'] },
      }),
    )
    expect(s.expected.BLANK_1).toEqual({ kind: 'text', accepted: ['a', 'first_value', 'b'] })
    expect(s.blanks[0].size).toBe('first_value'.length)
  })

  it('joins hints in blank order', () => {
    const s = spec(
      fromFillBlankBlock({
        template: '{{BLANK_2}} {{BLANK_1}}',
        solutions: { '1': 'a', '2': 'b' },
        ai_hints: { '1': 'One.', '2': 'Two.' },
      }),
    )
    expect(s.blanks.map((b) => b.id)).toEqual(['BLANK_2', 'BLANK_1'])
    expect(s.blanks.map((b) => b.position)).toEqual([1, 2])
    expect(s.explanation).toBe('Two. One.')
  })

  it('falls back to python for an unknown or missing language', () => {
    expect(spec(fromFillBlankBlock({ ...greet, language: 'cobol' })).language).toBe('python')
    expect(spec(fromFillBlankBlock({ ...greet, language: undefined })).language).toBe('python')
    expect(spec(fromFillBlankBlock({ ...greet, language: 'css' })).language).toBe('css')
  })

  it('refuses a template with no blanks', () => {
    expect(fromFillBlankBlock({ template: 'print(1)', solutions: {} })).toEqual({
      ok: false,
      error: 'This puzzle has no blanks.',
    })
  })

  // Review Focus 1
  it('names a blank that has no answer', () => {
    expect(
      fromFillBlankBlock({
        template: '{{BLANK_1}} {{BLANK_2}} {{BLANK_3}}',
        solutions: { '1': 'a', '2': 'b' },
      }),
    ).toEqual({ ok: false, error: "This puzzle can't be shown: BLANK_3 has no answer." })
  })

  // Review Focus 2
  it('turns a numeric solution into a string', () => {
    const s = spec(fromFillBlankBlock({ template: 'x = {{BLANK_1}}', solutions: { '1': 5 } }))
    expect(s.expected.BLANK_1).toEqual({ kind: 'text', accepted: ['5'] })
  })

  // Review Focus 4
  it('normalises CRLF and keeps tabs', () => {
    const s = spec(
      fromFillBlankBlock({ template: 'if x:\r\n\treturn {{BLANK_1}}\r\n', solutions: { '1': 'x' } }),
    )
    expect(s.template).toBe('if x:\n\treturn {{BLANK_1}}\n')
  })
})

describe('fromMultipleChoiceBlock', () => {
  it('makes each CHOICE a one-token slot fed by the choices', () => {
    const s = spec(fromMultipleChoiceBlock(double))
    expect(s.blanks).toEqual([
      { id: 'CHOICE_1', kind: 'slot', size: 1, position: 1 },
      { id: 'CHOICE_2', kind: 'slot', size: 1, position: 2 },
    ])
    expect(s.expected.CHOICE_1).toEqual({ kind: 'slot', tokens: ['def'] })
    expect(texts(s)).toEqual(['create', 'def', 'function', 'print', 'return', 'show'])
    expect(s.explanation).toBe('`def` starts a function. `return` hands back the result.')
  })

  it('lists an option shared by two blanks once', () => {
    const s = spec(
      fromMultipleChoiceBlock({
        template: '{{CHOICE_1}} {{CHOICE_2}}',
        choices: { '1': ['a', 'b'], '2': ['b', 'c'] },
        solutions: { '1': 'a', '2': 'c' },
      }),
    )
    expect(texts(s)).toEqual(['a', 'b', 'c'])
  })

  // Review Focus 3
  it('adds a token for each extra blank with the same answer', () => {
    const s = spec(
      fromMultipleChoiceBlock({
        template: '{{CHOICE_1}} a():\n{{CHOICE_2}} b():',
        choices: { '1': ['def', 'func'], '2': ['def', 'func'] },
        solutions: { '1': 'def', '2': 'def' },
      }),
    )
    expect(texts(s)).toEqual(['def', 'def', 'func'])
  })

  it('refuses an answer that is not among its choices', () => {
    expect(
      fromMultipleChoiceBlock({
        template: '{{CHOICE_1}}',
        choices: { '1': ['a', 'b'] },
        solutions: { '1': 'c' },
      }),
    ).toEqual({ ok: false, error: "This puzzle can't be shown: CHOICE_1's answer is not one of its choices." })
  })

  it('names a choice blank that has no answer', () => {
    expect(
      fromMultipleChoiceBlock({ template: '{{CHOICE_1}}', choices: { '1': ['a'] }, solutions: {} }),
    ).toEqual({ ok: false, error: "This puzzle can't be shown: CHOICE_1 has no answer." })
  })
})

describe('fromTapBuildBlock', () => {
  it('builds slots sized by their solution, with distractors in the bank', () => {
    const s = spec(fromTapBuildBlock(loop))
    expect(s.blanks).toEqual([{ id: 'SLOT_1', kind: 'slot', size: 3, position: 1 }])
    expect(s.expected.SLOT_1).toEqual({ kind: 'slot', tokens: ['i', ' in ', 'range(3)'] })
    expect(texts(s)).toEqual([' in ', ' of ', 'i', 'range(2)', 'range(3)'].sort())
    expect(s.tokens.map((t) => t.id).sort()).toEqual([0, 1, 2, 3, 4])
    expect(s.explanation).toBe(loop.explanation)
  })

  it('shuffles the same way every time, seeded by the template', () => {
    const a = spec(fromTapBuildBlock(loop)).tokens
    const b = spec(fromTapBuildBlock(loop)).tokens
    expect(a).toEqual(b)
    const order = (t: string) => spec(fromTapBuildBlock({ ...loop, template: t })).tokens.map((x) => x.text)
    const orders = new Set(['a', 'b', 'c', 'd', 'e', 'f'].map((t) => order(`${t} {{SLOT_1}}`).join('|')))
    expect(orders.size).toBeGreaterThan(1)
  })

  it('refuses a token that is blank after trimming', () => {
    expect(fromTapBuildBlock({ ...loop, distractors: ['  '] })).toEqual({
      ok: false,
      error: "This puzzle can't be shown: one of its tokens is empty.",
    })
  })

  it('names a slot that has no answer', () => {
    expect(fromTapBuildBlock({ template: '{{SLOT_1}}', solutions: { '1': [] } })).toEqual({
      ok: false,
      error: "This puzzle can't be shown: SLOT_1 has no answer.",
    })
  })
})

describe('fromExercise', () => {
  it('reads the exercise detail reply', () => {
    const s = spec(
      fromExercise({
        template: 'print({{BLANK_1}})',
        solutions: { '1': '"hi"' },
        alternativeSolutions: { '1': ["'hi'"] },
        programming_language: 'python',
      }),
    )
    expect(s.expected.BLANK_1).toEqual({ kind: 'text', accepted: ['"hi"', "'hi'"] })
    expect(s.explanation).toBe('')
  })

  it('trims stored answers, as the grader trims what the learner types', () => {
    const s = spec(
      fromExercise({
        template: 'x = {{BLANK_1}}',
        solutions: { '1': 'print ' },
        alternativeSolutions: { '1': [' echo', '   ', 'print'] },
      }),
    )
    expect(s.expected.BLANK_1).toEqual({ kind: 'text', accepted: ['print', 'echo'] })
  })

  it('falls back to template_code', () => {
    const s = spec(fromExercise({ template_code: 'x = {{BLANK_1}}', solutions: { '1': '1' } }))
    expect(s.template).toBe('x = {{BLANK_1}}')
  })
})

describe('a placeholder used twice', () => {
  it('becomes one blank, so the bank holds no spare token', () => {
    const s = spec(
      fromMultipleChoiceBlock({
        template: '{{CHOICE_1}} a():\n{{CHOICE_1}} b():',
        choices: { '1': ['def', 'func'] },
        solutions: { '1': 'def' },
      }),
    )
    expect(s.blanks).toEqual([{ id: 'CHOICE_1', kind: 'slot', size: 1, position: 1 }])
    expect(texts(s)).toEqual(['def', 'func'])
  })

  it('counts typed blanks once', () => {
    const s = spec(
      fromFillBlankBlock({
        template: '{{BLANK_1}} = 5\nprint({{BLANK_1}}, {{BLANK_2}})',
        solutions: { '1': 'x', '2': 'y' },
      }),
    )
    expect(s.blanks.map((b) => [b.id, b.position])).toEqual([
      ['BLANK_1', 1],
      ['BLANK_2', 2],
    ])
  })
})

describe('expected output', () => {
  it('reads expected output', () => {
    expect(spec(fromTapBuildBlock({ ...loop, expected_output: '3\n' })).expectedOutput).toBe('3')
    expect(spec(fromFillBlankBlock({ ...greet, expected_output: '3\n' })).expectedOutput).toBe('3')
    expect(spec(fromMultipleChoiceBlock({ ...double, expected_output: '3\n' })).expectedOutput).toBe('3')
  })

  it('keeps the author text as plain text, trimming only trailing newlines', () => {
    const s = spec(fromTapBuildBlock({ ...loop, expected_output: '  <b>0</b>\n1\n\n' }))
    expect(s.expectedOutput).toBe('  <b>0</b>\n1')
  })

  it('blank expected output is absent', () => {
    for (const v of ['  \n', '', undefined]) {
      expect(spec(fromTapBuildBlock({ ...loop, expected_output: v })).expectedOutput).toBeUndefined()
      expect(spec(fromFillBlankBlock({ ...greet, expected_output: v })).expectedOutput).toBeUndefined()
      expect(spec(fromMultipleChoiceBlock({ ...double, expected_output: v })).expectedOutput).toBeUndefined()
    }
    expect(spec(fromTapBuildBlock(loop))).not.toHaveProperty('expectedOutput')
  })

  it('is never set for an exercise', () => {
    const s = spec(fromExercise({ template: 'print({{BLANK_1}})', solutions: { '1': '"hi"' } }))
    expect(s.expectedOutput).toBeUndefined()
  })
})

describe('a stray placeholder', () => {
  const refusal = (what: string) => ({
    ok: false,
    error: `This puzzle can't be shown: ${what} in its code is not one of its blanks.`,
  })

  it.each(['{{SLOT_1}}', '{{BLANK_}}', '{{BLANK_x}}', '{{blank_2}}', '{{ BLANK_2 }}', '{{BLANK_2}', '{{BLANK_2', '{{}}'])(
    'refuses %s in a fill-blank template',
    (stray) => {
      const template = `x = {{BLANK_1}}\ny = ${stray}`
      expect(fromFillBlankBlock({ template, solutions: { '1': 'a', '2': 'b' } })).toEqual(refusal(stray))
      expect(fromExercise({ template, solutions: { '1': 'a', '2': 'b' } })).toEqual(refusal(stray))
    },
  )

  it('refuses another kind in the tapped puzzles', () => {
    expect(
      fromMultipleChoiceBlock({
        template: '{{CHOICE_1}} {{BLANK_1}}',
        choices: { '1': ['a', 'b'] },
        solutions: { '1': 'a' },
      }),
    ).toEqual(refusal('{{BLANK_1}}'))
    expect(fromTapBuildBlock({ ...loop, template: '{{SLOT_1}} {{CHOICE_2}}' })).toEqual(refusal('{{CHOICE_2}}'))
  })

  it('refuses code that uses double braces, which nobody could tell from a broken blank', () => {
    expect(
      fromFillBlankBlock({ template: 'print(f"{{x}} {{{BLANK_1}}}")', solutions: { '1': 'x' } }),
    ).toEqual(refusal('{{x}}'))
  })

  it('allows single braces, also right around a blank', () => {
    const template = 'd = {"a": {"b": 1}}\nprint(f"{{{BLANK_1}}}{{{BLANK_1}}}")'
    expect(spec(fromFillBlankBlock({ template, solutions: { '1': 'd' } })).template).toBe(template)
  })
})

describe('pieces that look the same', () => {
  it('refuses a distractor that differs from a piece only by its spaces', () => {
    expect(fromTapBuildBlock({ ...loop, distractors: ['in'] })).toEqual({
      ok: false,
      error: 'This puzzle can\'t be shown: its pieces " in " and "in" look the same.',
    })
  })

  it('refuses them across the choices of two blanks', () => {
    expect(
      fromMultipleChoiceBlock({
        template: '{{CHOICE_1}} {{CHOICE_2}}',
        choices: { '1': ['a', 'b'], '2': ['b ', 'c'] },
        solutions: { '1': 'a', '2': 'c' },
      }),
    ).toEqual({ ok: false, error: 'This puzzle can\'t be shown: its pieces "b" and "b " look the same.' })
  })

  it('allows the same piece twice', () => {
    const s = spec(fromTapBuildBlock({ ...loop, distractors: [' in '] }))
    expect(texts(s).filter((t) => t === ' in ')).toHaveLength(2)
  })
})

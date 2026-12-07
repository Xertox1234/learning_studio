// Shared types for the puzzle module. A PuzzleSpec is what every content shape
// (lesson blocks, exercises) is parsed into; nothing past the parsers knows
// which shape a puzzle came from.

export type PuzzleLanguage = 'python' | 'javascript' | 'html' | 'css' | 'java' | 'cpp'

export type BlankKind = 'text' | 'slot'

export interface BlankDef {
  /** The placeholder name from the template, e.g. "BLANK_1", "SLOT_2", "CHOICE_1". */
  id: string
  kind: BlankKind
  /** For a slot: how many tokens it takes. For a text blank: a minimum width in characters. */
  size: number
  /** 1-based position among all blanks, for labels such as "Blank 2 of 3". */
  position: number
}

export interface Token {
  id: number
  text: string
}

export type Mark = 'correct' | 'incorrect'

export type Expected = { kind: 'text'; accepted: string[] } | { kind: 'slot'; tokens: string[] }

export interface PuzzleSpec {
  language: PuzzleLanguage
  /** Placeholders as {{BLANK_n}} / {{SLOT_n}} / {{CHOICE_n}}. */
  template: string
  /** In template order. */
  blanks: BlankDef[]
  /** Already shuffled. */
  tokens: Token[]
  /** Keyed by blank id. */
  expected: Record<string, Expected>
  /** Plain text; may contain `code` spans. */
  explanation: string
  /** What the finished code prints, as the author wrote it. Plain text; absent when none was given. */
  expectedOutput?: string
}

export type ParseResult = { ok: true; spec: PuzzleSpec } | { ok: false; error: string }

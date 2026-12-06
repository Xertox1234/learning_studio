// Answer state for one code puzzle, kept outside React and outside CodeMirror.
//
// CodeMirror widgets subscribe to this store and patch their own DOM when it
// changes, so typing or placing a token never makes CodeMirror redraw a widget.
// React reads the same store through useSyncExternalStore.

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

export type Mark = 'correct' | 'incorrect' | null

export interface PuzzleState {
  text: Readonly<Record<string, string>>
  /** Token ids placed in each slot, in order. */
  slots: Readonly<Record<string, readonly number[]>>
  marks: Readonly<Record<string, Mark>>
}

type Listener = () => void

export class PuzzleStore {
  private state: PuzzleState
  private readonly listeners = new Set<Listener>()
  readonly blanks: readonly BlankDef[]
  readonly tokens: readonly Token[]

  constructor(blanks: readonly BlankDef[], tokens: readonly Token[]) {
    this.blanks = blanks
    this.tokens = tokens
    this.state = PuzzleStore.empty(blanks)
  }

  private static empty(blanks: readonly BlankDef[]): PuzzleState {
    const text: Record<string, string> = {}
    const slots: Record<string, number[]> = {}
    for (const b of blanks) {
      if (b.kind === 'text') text[b.id] = ''
      else slots[b.id] = []
    }
    return { text, slots, marks: {} }
  }

  getSnapshot = (): PuzzleState => this.state

  subscribe = (listener: Listener): (() => void) => {
    this.listeners.add(listener)
    return () => {
      this.listeners.delete(listener)
    }
  }

  private set(next: PuzzleState): void {
    this.state = next
    for (const l of this.listeners) l()
  }

  /** Editing an answer clears the marks: the old verdict no longer applies. */
  setText(id: string, value: string): void {
    this.set({ ...this.state, text: { ...this.state.text, [id]: value }, marks: {} })
  }

  usedTokenIds(): Set<number> {
    const used = new Set<number>()
    for (const ids of Object.values(this.state.slots)) for (const id of ids) used.add(id)
    return used
  }

  tokenText(id: number): string {
    return this.tokens.find((t) => t.id === id)?.text ?? ''
  }

  /** Put a token into the first slot that still has room. Returns false when every slot is full. */
  place(tokenId: number): boolean {
    if (this.usedTokenIds().has(tokenId)) return false
    const target = this.blanks.find(
      (b) => b.kind === 'slot' && (this.state.slots[b.id]?.length ?? 0) < b.size,
    )
    if (!target) return false
    const current = this.state.slots[target.id] ?? []
    this.set({
      ...this.state,
      slots: { ...this.state.slots, [target.id]: [...current, tokenId] },
      marks: {},
    })
    return true
  }

  removeAt(slotId: string, index: number): void {
    const current = this.state.slots[slotId] ?? []
    this.set({
      ...this.state,
      slots: { ...this.state.slots, [slotId]: current.filter((_, i) => i !== index) },
      marks: {},
    })
  }

  /** Take back the most recently filled position: the last token of the last non-empty slot. */
  removeLast(): void {
    const filled = [...this.blanks].reverse().find(
      (b) => b.kind === 'slot' && (this.state.slots[b.id]?.length ?? 0) > 0,
    )
    if (!filled) return
    this.removeAt(filled.id, (this.state.slots[filled.id]?.length ?? 1) - 1)
  }

  setMarks(marks: Record<string, Mark>): void {
    this.set({ ...this.state, marks })
  }

  reset(): void {
    this.set(PuzzleStore.empty(this.blanks))
  }

  isComplete(): boolean {
    return this.blanks.every((b) =>
      b.kind === 'text'
        ? (this.state.text[b.id] ?? '').trim() !== ''
        : (this.state.slots[b.id]?.length ?? 0) === b.size,
    )
  }

  /** The text a blank currently holds: what was typed, or the placed tokens joined. */
  answerText(b: BlankDef): string {
    if (b.kind === 'text') return this.state.text[b.id] ?? ''
    return (this.state.slots[b.id] ?? []).map((id) => this.tokenText(id)).join('')
  }
}

export const PLACEHOLDER_RE = /\{\{(BLANK|SLOT|CHOICE)_(\d+)\}\}/g

/**
 * Find the blanks in a template. `slotSizes` gives the token count of each slot;
 * CHOICE blanks are one-token slots.
 */
export function parseBlanks(template: string, slotSizes: Record<string, number>): BlankDef[] {
  const blanks: BlankDef[] = []
  for (const m of template.matchAll(PLACEHOLDER_RE)) {
    const id = m[0].slice(2, -2)
    const kind: BlankKind = m[1] === 'BLANK' ? 'text' : 'slot'
    const size = kind === 'slot' ? (m[1] === 'CHOICE' ? 1 : slotSizes[id] ?? 1) : 6
    blanks.push({ id, kind, size, position: blanks.length + 1 })
  }
  return blanks
}

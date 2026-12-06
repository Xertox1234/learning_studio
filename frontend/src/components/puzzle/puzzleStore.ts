// Answer state for one code puzzle, kept outside React and outside CodeMirror.
//
// CodeMirror widgets subscribe to this store and patch their own DOM when it
// changes, so typing or placing a token never makes CodeMirror redraw a widget.
// React reads the same store through useSyncExternalStore.

import type { BlankDef, Mark, PuzzleSpec, Token } from './types'

export interface PuzzleState {
  text: Readonly<Record<string, string>>
  /** Token ids placed in each slot, in order. */
  slots: Readonly<Record<string, readonly number[]>>
  /** A blank with no entry has not been checked since its last edit. */
  marks: Readonly<Record<string, Mark>>
  /** Token ids in the order they were placed, so Remove takes back the latest. */
  history: readonly number[]
  /** The gap a hint is pointing at, ringed until the next change of any kind. */
  hinted: string | null
}

type Listener = () => void

export class PuzzleStore {
  private state: PuzzleState
  private readonly listeners = new Set<Listener>()
  readonly blanks: readonly BlankDef[]
  readonly tokens: readonly Token[]

  constructor(spec: PuzzleSpec) {
    this.blanks = spec.blanks
    this.tokens = spec.tokens
    this.state = PuzzleStore.empty(spec.blanks)
  }

  private static empty(blanks: readonly BlankDef[]): PuzzleState {
    const text: Record<string, string> = {}
    const slots: Record<string, number[]> = {}
    for (const b of blanks) {
      if (b.kind === 'text') text[b.id] = ''
      else slots[b.id] = []
    }
    return { text, slots, marks: {}, history: [], hinted: null }
  }

  /** Every blank was checked and is correct: the answer is final. */
  isLocked(): boolean {
    const marks = Object.values(this.state.marks)
    return marks.length > 0 && marks.every((m) => m === 'correct')
  }

  getSnapshot = (): PuzzleState => this.state

  subscribe = (listener: Listener): (() => void) => {
    this.listeners.add(listener)
    return () => {
      this.listeners.delete(listener)
    }
  }

  /** Every change clears the hint ring unless it is the one setting it. */
  private set(next: PuzzleState, hinted: string | null = null): void {
    this.state = { ...next, hinted }
    for (const l of this.listeners) l()
  }

  /** Editing an answer clears the marks: the old verdict no longer applies. */
  setText(id: string, value: string): void {
    if (this.isLocked()) return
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
    if (this.isLocked() || this.usedTokenIds().has(tokenId)) return false
    const target = this.blanks.find(
      (b) => b.kind === 'slot' && (this.state.slots[b.id]?.length ?? 0) < b.size,
    )
    if (!target) return false
    const current = this.state.slots[target.id] ?? []
    this.set({
      ...this.state,
      slots: { ...this.state.slots, [target.id]: [...current, tokenId] },
      marks: {},
      history: [...this.state.history, tokenId],
    })
    return true
  }

  removeAt(slotId: string, index: number): void {
    if (this.isLocked()) return
    const current = this.state.slots[slotId] ?? []
    const tokenId = current[index]
    if (tokenId === undefined) return
    this.set({
      ...this.state,
      slots: { ...this.state.slots, [slotId]: current.filter((_, i) => i !== index) },
      marks: {},
      history: this.state.history.filter((id) => id !== tokenId),
    })
  }

  /** Take back the token placed most recently. */
  removeLast(): void {
    const tokenId = this.state.history.at(-1)
    if (tokenId === undefined) return
    for (const [slotId, ids] of Object.entries(this.state.slots)) {
      const index = ids.indexOf(tokenId)
      if (index !== -1) return this.removeAt(slotId, index)
    }
  }

  /** Hint: replace a typed gap's text. */
  fillText(id: string, value: string): void {
    this.setText(id, value)
  }

  /**
   * Hint: make a slot hold exactly these tokens. Whatever it held goes back to
   * the bank, and a token taken from another slot leaves that slot, so no
   * token is ever in two places.
   */
  fillSlot(id: string, tokenIds: readonly number[]): void {
    if (this.isLocked()) return
    const moving = new Set(tokenIds)
    const leaving = new Set(this.state.slots[id] ?? [])
    const slots: Record<string, readonly number[]> = {}
    for (const [slotId, ids] of Object.entries(this.state.slots)) {
      slots[slotId] = slotId === id ? [...tokenIds] : ids.filter((t) => !moving.has(t))
    }
    const kept = this.state.history.filter((t) => !moving.has(t) && !leaving.has(t))
    this.set({ ...this.state, slots, marks: {}, history: [...kept, ...tokenIds] })
  }

  /** Ring a gap (or clear the ring with null) without touching any answer. */
  setHinted(id: string | null): void {
    this.set(this.state, id)
  }

  setMarks(marks: Record<string, Mark>): void {
    this.set({ ...this.state, marks })
  }

  reset(): void {
    if (this.isLocked()) return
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

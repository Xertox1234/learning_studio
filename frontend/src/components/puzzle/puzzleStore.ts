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
  /** The gap a hint is pointing at, marked until the next change of any kind. */
  hinted: string | null
  /** Token ids that came back from a wrong slot, so the bank can mark them as tried. */
  tried: readonly number[]
  /** A placed token picked up and waiting for a tap on where to move it. */
  armed: { slot: string; index: number } | null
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
    return { text, slots, marks: {}, history: [], hinted: null, tried: [], armed: null }
  }

  /** Every blank was checked and is correct: the answer is final. */
  isLocked(): boolean {
    const marks = Object.values(this.state.marks)
    return marks.length > 0 && marks.every((m) => m === 'correct')
  }

  /** Set while a hint is applied for a caller that keeps its own focus: widgets must not take it. */
  keepFocus = false

  /** Run a change that must not move focus (a hint pressed from the tutor panel). */
  withoutFocus(change: () => void): void {
    this.keepFocus = true
    try {
      change()
    } finally {
      this.keepFocus = false
    }
  }

  getSnapshot = (): PuzzleState => this.state

  subscribe = (listener: Listener): (() => void) => {
    this.listeners.add(listener)
    return () => {
      this.listeners.delete(listener)
    }
  }

  /** Every change clears the hint's mark and the armed token unless it is the one setting them. */
  private set(
    next: PuzzleState,
    hinted: string | null = null,
    armed: PuzzleState['armed'] = null,
  ): void {
    this.state = { ...next, hinted, armed }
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
    const values = Object.values(marks)
    const allCorrect = values.length > 0 && values.every((m) => m === 'correct')
    this.set({ ...this.state, marks, tried: allCorrect ? [] : this.state.tried })
  }

  /**
   * Empty every slot marked incorrect and return its token ids in slot order.
   * They join `tried`; the marks stay until the next edit. Typed blanks are untouched.
   */
  returnIncorrect(): number[] {
    if (this.isLocked()) return []
    const returned: number[] = []
    const slots: Record<string, readonly number[]> = { ...this.state.slots }
    for (const b of this.blanks) {
      if (b.kind !== 'slot' || this.state.marks[b.id] !== 'incorrect') continue
      returned.push(...(slots[b.id] ?? []))
      slots[b.id] = []
    }
    if (returned.length === 0) return []
    const gone = new Set(returned)
    this.set({
      ...this.state,
      slots,
      history: this.state.history.filter((id) => !gone.has(id)),
      tried: [...this.state.tried.filter((id) => !gone.has(id)), ...returned],
    })
    return returned
  }

  /** Pick up a placed token. Does nothing once the answer is locked. */
  arm(slot: string, index: number): void {
    if (this.isLocked()) return
    this.set(this.state, this.state.hinted, { slot, index })
  }

  disarm(): void {
    if (this.state.armed === null) return
    this.set(this.state, this.state.hinted)
  }

  /** The current state object; states are never mutated, so it is safe to keep. */
  snapshot(): PuzzleState {
    return this.state
  }

  /**
   * Put back the answer from a state taken with snapshot(): pieces, typing, marks
   * and tried tags. The armed token and the hint mark are transient and are cleared.
   * Ignored once the answer is locked.
   */
  restore(state: PuzzleState): void {
    if (this.isLocked()) return
    this.set(state)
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

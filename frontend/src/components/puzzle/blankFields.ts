// CodeMirror extension that turns {{BLANK_N}}, {{SLOT_N}} and {{CHOICE_N}} placeholders
// into fields that sit inside the line of code.
//
// The rules that keep the fields stable:
// - Decorations are built once, from the template, in a StateField. The document is
//   read-only, so they never need rebuilding.
// - A widget's eq() compares only the blank's id. CodeMirror therefore keeps the same
//   DOM element for the life of the editor: typing, checking or switching theme never
//   recreates it, so focus and the caret stay where they are.
// - What a field shows comes from the PuzzleStore. Each widget subscribes to it and
//   patches its own element; nothing about the answer is passed through CodeMirror.
// - ignoreEvent() keeps its default (true): the editor ignores events inside the fields.
// - Wrong-line marks live in wrongLines.ts, a separate extension, so a check never
//   touches these widgets.

import { RangeSetBuilder, StateField, type EditorState, type Extension } from '@codemirror/state'
import { Decoration, EditorView, WidgetType, type DecorationSet } from '@codemirror/view'
import type { PuzzleStore } from './puzzleStore'
import type { BlankDef, Mark } from './types'

const PLACEHOLDER_RE = /\{\{(?:BLANK|SLOT|CHOICE)_\d+\}\}/g

export interface FieldContext {
  /** Called when Enter is pressed in a text field; once for a held key. */
  onEnter: () => void
}

const cleanups = new WeakMap<HTMLElement, () => void>()

function markClass(el: HTMLElement, mark: Mark | undefined, hinted: boolean): void {
  el.classList.toggle('pz-correct', mark === 'correct')
  el.classList.toggle('pz-incorrect', mark === 'incorrect')
  el.classList.toggle('pz-hinted', hinted)
}

const SVG_NS = 'http://www.w3.org/2000/svg'

/** A small stroked icon for a chip: ✓ for a correct piece, ✕ (take it out) otherwise. */
function chipMark(correct: boolean): SVGSVGElement {
  const svg = document.createElementNS(SVG_NS, 'svg')
  svg.setAttribute('class', correct ? 'pz-okm' : 'pz-rmm')
  svg.setAttribute('viewBox', '0 0 12 12')
  svg.setAttribute('aria-hidden', 'true')
  svg.setAttribute('focusable', 'false')
  svg.setAttribute('fill', 'none')
  svg.setAttribute('stroke', 'currentColor')
  svg.setAttribute('stroke-width', '1.6')
  svg.setAttribute('stroke-linecap', 'round')
  svg.setAttribute('stroke-linejoin', 'round')
  const path = document.createElementNS(SVG_NS, 'path')
  path.setAttribute('d', correct ? 'M2.5 6.5l2.5 2.5 4.5-5' : 'M3 3l6 6M9 3l-6 6')
  svg.append(path)
  return svg
}

/** Touch screens pick a chip up first and take it out on a second tap; a mouse takes it out at once. */
function coarsePointer(): boolean {
  return typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches
}

class TextFieldWidget extends WidgetType {
  constructor(
    readonly def: BlankDef,
    readonly total: number,
    readonly store: PuzzleStore,
    readonly ctx: FieldContext,
  ) {
    super()
  }

  eq(other: TextFieldWidget): boolean {
    return other.def.id === this.def.id
  }

  toDOM(): HTMLElement {
    const { def, store } = this
    const input = document.createElement('input')
    input.type = 'text'
    input.className = 'pz-field'
    input.dataset.blank = def.id
    input.setAttribute('aria-label', `Blank ${def.position} of ${this.total}`)
    input.autocomplete = 'off'
    input.spellcheck = false
    input.setAttribute('autocapitalize', 'off')
    input.setAttribute('autocorrect', 'off')
    input.setAttribute('enterkeyhint', 'done')

    // Code is monospace, so the width in ch matches the text exactly.
    const fit = (): void => {
      input.style.width = `${Math.max(input.value.length, def.size) + 1}ch`
    }

    // A hint that starts pointing at this gap brings focus here, so a keyboard
    // or screen-reader user lands where the hint said.
    let wasHinted = false
    const sync = (): void => {
      const s = store.getSnapshot()
      const hinted = s.hinted === def.id
      if (hinted && !wasHinted && !store.keepFocus) input.focus()
      wasHinted = hinted
      const value = s.text[def.id] ?? ''
      if (input.value !== value) input.value = value
      input.readOnly = store.isLocked()
      markClass(input, s.marks[def.id], s.hinted === def.id)
      input.setAttribute('aria-invalid', s.marks[def.id] === 'incorrect' ? 'true' : 'false')
      fit()
    }

    input.addEventListener('input', () => {
      fit()
      store.setText(def.id, input.value)
    })
    input.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && !e.metaKey && !e.ctrlKey) {
        e.preventDefault()
        // A held key must not run on past what a check said.
        if (!e.repeat) this.ctx.onEnter()
      }
    })

    // The wrapper carries the 44px touch hit area (puzzle.css). A tap on it,
    // outside the input itself, puts focus in the input.
    const wrap = document.createElement('span')
    wrap.className = 'pz-field-wrap'
    wrap.append(input)
    wrap.addEventListener('click', (e) => {
      if (e.target !== input) input.focus()
    })

    cleanups.set(wrap, store.subscribe(sync))
    sync()
    return wrap
  }

  destroy(dom: HTMLElement): void {
    cleanups.get(dom)?.()
    cleanups.delete(dom)
  }
}

class SlotWidget extends WidgetType {
  constructor(
    readonly def: BlankDef,
    readonly store: PuzzleStore,
    /** 1-based line of the placeholder; the document is read-only, so it never moves. */
    readonly line: number,
  ) {
    super()
  }

  eq(other: SlotWidget): boolean {
    return other.def.id === this.def.id
  }

  toDOM(): HTMLElement {
    const { def, store } = this
    const slot = document.createElement('span')
    slot.className = 'pz-slot'
    slot.dataset.blank = def.id
    slot.setAttribute('role', 'group')
    // Focus lands on the slot itself when its last chip is removed by keyboard.
    slot.tabIndex = -1

    // Set when a chip is removed while focused, so focus can follow the rebuild.
    let refocus: number | null = null

    const render = (): void => {
      const s = store.getSnapshot()
      const placed = s.slots[def.id] ?? []
      const texts = placed.map((id) => store.tokenText(id).trim())
      const empty = def.size - placed.length
      slot.setAttribute(
        'aria-label',
        `Slot ${def.position}: ${texts.length ? texts.join(', ') : 'empty'}` +
          (empty > 0 && texts.length ? `, ${empty} more` : ''),
      )
      markClass(slot, s.marks[def.id], s.hinted === def.id)

      // Rebuild the chips inside the slot. This is the slot's own DOM; CodeMirror's
      // widget element (the span) stays the same.
      const locked = store.isLocked()
      // A rebuild while a chip has focus (Backspace, Remove) must not drop focus.
      if (refocus === null && document.activeElement?.parentElement === slot) {
        refocus = Array.prototype.indexOf.call(slot.querySelectorAll('.pz-chip'), document.activeElement)
      }
      const chips: HTMLButtonElement[] = []
      slot.replaceChildren()
      const correct = s.marks[def.id] === 'correct'
      placed.forEach((tokenId, index) => {
        const text = store.tokenText(tokenId)
        const isArmed = s.armed?.slot === def.id && s.armed.index === index
        const chip = document.createElement('button')
        chip.type = 'button'
        chip.className = isArmed ? 'pz-chip pz-armed' : 'pz-chip'
        chip.disabled = locked
        chip.append(text, chipMark(correct))
        if (isArmed) {
          chip.setAttribute('aria-pressed', 'true')
          chip.setAttribute('aria-label', `Line ${this.line} gap: ${text.trim()}. Tap again to take it out`)
        } else {
          chip.setAttribute('aria-label', `Remove ${text.trim()}`)
        }
        chip.addEventListener('click', () => {
          if (document.activeElement === chip) refocus = index
          if (isArmed || !coarsePointer()) store.removeAt(def.id, index)
          else store.arm(def.id, index)
        })
        chips.push(chip)
        slot.append(chip)
      })
      for (let i = 0; i < empty; i++) {
        const hole = document.createElement('span')
        hole.className = 'pz-hole'
        hole.setAttribute('aria-hidden', 'true')
        slot.append(hole)
      }
      if (refocus !== null) {
        ;(chips[Math.min(refocus, chips.length - 1)] ?? slot).focus()
        refocus = null
      }
    }

    cleanups.set(slot, store.subscribe(render))
    render()
    return slot
  }

  destroy(dom: HTMLElement): void {
    cleanups.get(dom)?.()
    cleanups.delete(dom)
  }
}

/** Build the decorations once from the template text. */
function buildDecorations(
  state: EditorState,
  store: PuzzleStore,
  ctx: FieldContext,
): DecorationSet {
  const builder = new RangeSetBuilder<Decoration>()
  const byId = new Map(store.blanks.map((b) => [b.id, b]))
  for (const m of state.doc.toString().matchAll(PLACEHOLDER_RE)) {
    const def = byId.get(m[0].slice(2, -2))
    if (!def || m.index === undefined) continue
    const widget =
      def.kind === 'text'
        ? new TextFieldWidget(def, store.blanks.length, store, ctx)
        : new SlotWidget(def, store, state.doc.lineAt(m.index).number)
    builder.add(m.index, m.index + m[0].length, Decoration.replace({ widget }))
  }
  return builder.finish()
}

export function blankFields(store: PuzzleStore, ctx: FieldContext): Extension {
  const field = StateField.define<DecorationSet>({
    create: (state) => buildDecorations(state, store, ctx),
    update: (deco, tr) => deco.map(tr.changes),
    provide: (f) => [
      EditorView.decorations.from(f),
      // Cursor motion skips over a field as one unit.
      EditorView.atomicRanges.of((view) => view.state.field(f)),
    ],
  })
  return field
}

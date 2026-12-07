import { useEffect, useRef, useSyncExternalStore, type KeyboardEvent } from 'react'
import { RotateCcw } from 'lucide-react'
import OutputStrip from './OutputStrip'
import PuzzleCode from './PuzzleCode'
import ResultPreview from './ResultPreview'
import TokenBank from './TokenBank'
import type { PuzzleState } from './puzzleStore'
import type { Puzzle } from './usePuzzle'
import type { PuzzleLanguage, PuzzleSpec } from './types'
import { isTyping } from './isTyping'

interface Props {
  puzzle: Puzzle
  spec: PuzzleSpec
  isDark: boolean
  /** Enter in a typed blank: the wrapper decides whether that checks or continues. */
  onEnter: () => void
  /** Called after Start over has emptied the puzzle, with the state from just before. */
  onStartOver?: (before: PuzzleState) => void
  /** Number keys, Esc and the key legend. Off unless the wrapper turns them on. */
  shortcuts?: boolean
  /** Just started over: the empty gaps take the quieter outline (class `pz-fresh`). */
  fresh?: boolean
}

const FILE_NAME: Record<PuzzleLanguage, string> = {
  python: 'main.py',
  javascript: 'script.js',
  html: 'index.html',
  css: 'style.css',
  java: 'Main.java',
  cpp: 'main.cpp',
}

/**
 * The code with its blanks under a file bar holding Start over, the author's
 * expected output when there is one, the token bank for slots, and a preview
 * once an HTML or CSS answer is correct. The footer (Check /
 * Continue) belongs to the wrapper, so lessons and exercise pages can differ.
 */
export default function PuzzleCard({
  puzzle,
  spec,
  isDark,
  onEnter,
  onStartOver,
  shortcuts = false,
  fresh = false,
}: Props) {
  const { store, status } = puzzle
  const snap = useSyncExternalStore(store.subscribe, store.getSnapshot)
  const locked = status === 'correct'
  const hasSlots = spec.blanks.some((b) => b.kind === 'slot')
  // Empty: no piece placed and nothing typed, so Start over has nothing to clear.
  const empty =
    store.usedTokenIds().size === 0 && Object.values(snap.text).every((t) => t === '')
  const showPreview = locked && (spec.language === 'html' || spec.language === 'css')

  const root = useRef<HTMLDivElement>(null)
  const startOverButton = useRef<HTMLButtonElement>(null)
  // Start over disables itself (the puzzle is empty), so focus on it would drop to the page.
  const refocus = useRef(false)
  const startOver = () => {
    refocus.current = document.activeElement === startOverButton.current
    const before = store.snapshot()
    store.reset()
    onStartOver?.(before)
  }
  // After the reset render, when the pieces are back in the bank. It runs before
  // the wrapper's effects, so a wrapper can still move focus on (lessons: to Undo).
  useEffect(() => {
    if (!refocus.current) return
    refocus.current = false
    const card = root.current
    const piece = card?.querySelector<HTMLElement>('.pz-token:not([aria-disabled="true"])')
    ;(piece ?? card)?.focus()
  })

  // Backspace inside the card, outside a text field, takes back the last piece.
  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    // Esc in a typed gap moves to the first piece still in the bank.
    if (shortcuts && hasSlots && e.key === 'Escape' && !e.defaultPrevented) {
      if (e.target instanceof Element && e.target.closest('.pz-field')) {
        const piece = e.currentTarget.querySelector<HTMLButtonElement>(
          '.pz-token:not([aria-disabled="true"])',
        )
        if (piece) {
          e.preventDefault()
          piece.focus()
        }
      }
      return
    }
    if (!hasSlots || locked || e.defaultPrevented) return
    if (e.key !== 'Backspace' || e.metaKey || e.ctrlKey || e.altKey || isTyping(e.target)) return
    e.preventDefault()
    store.removeLast()
  }

  return (
    // The handler only catches Backspace bubbling up from the card's own buttons.
    <div
      className={`pz-vars pz-puzzle ${showPreview ? 'pz-with-preview' : ''} ${fresh ? 'pz-fresh' : ''}`}
      onKeyDown={onKeyDown}
      ref={root}
      // Focusable from script only: where focus lands when a control it was on goes away.
      tabIndex={-1}
    >
      <div className="pz-workspace">
        <div className={`pz-panel ${locked ? 'pz-locked' : ''}`}>
          <div className="pz-panel-bar">
            <span className="pz-file">{FILE_NAME[spec.language]}</span>
            <button
              ref={startOverButton}
              type="button"
              className="pz-startover"
              onClick={startOver}
              disabled={empty || locked}
            >
              <RotateCcw aria-hidden /> Start over
            </button>
          </div>
          <PuzzleCode spec={spec} store={store} isDark={isDark} onEnter={onEnter} />
          <OutputStrip text={spec.expectedOutput} />
        </div>
        {showPreview && <ResultPreview spec={spec} store={store} />}
      </div>
      {hasSlots && <TokenBank store={store} locked={locked} shortcuts={shortcuts} />}
    </div>
  )
}

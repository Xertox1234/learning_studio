import { useEffect, useSyncExternalStore } from 'react'
import { RotateCcw, Undo2 } from 'lucide-react'
import PuzzleCode from './PuzzleCode'
import ResultPreview from './ResultPreview'
import TokenBank from './TokenBank'
import type { Puzzle } from './usePuzzle'
import type { PuzzleLanguage, PuzzleSpec } from './types'

interface Props {
  puzzle: Puzzle
  spec: PuzzleSpec
  isDark: boolean
  /** Enter in a typed blank: the wrapper decides whether that checks or continues. */
  onEnter: () => void
}

const FILE_NAME: Record<PuzzleLanguage, string> = {
  python: 'main.py',
  javascript: 'script.js',
  html: 'index.html',
  css: 'style.css',
  java: 'Main.java',
  cpp: 'main.cpp',
}

function isTyping(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false
  return target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName)
}

/**
 * The code with its blanks, the Remove/Reset tools and the token bank for slots,
 * and a preview once an HTML or CSS answer is correct. The footer (Check /
 * Continue) belongs to the wrapper, so lessons and exercise pages can differ.
 */
export default function PuzzleCard({ puzzle, spec, isDark, onEnter }: Props) {
  const { store, status } = puzzle
  useSyncExternalStore(store.subscribe, store.getSnapshot)
  const locked = status === 'correct'
  const hasSlots = spec.blanks.some((b) => b.kind === 'slot')
  const nothingPlaced = store.usedTokenIds().size === 0
  const showPreview = locked && (spec.language === 'html' || spec.language === 'css')

  // Backspace outside a text field takes back the last piece.
  useEffect(() => {
    if (!hasSlots || locked) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Backspace' || e.metaKey || e.ctrlKey || e.altKey || isTyping(e.target)) return
      e.preventDefault()
      store.removeLast()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [hasSlots, locked, store])

  return (
    <div className={`pz-vars pz-puzzle ${showPreview ? 'pz-with-preview' : ''}`}>
      <div className="pz-workspace">
        <div className={`pz-panel ${locked ? 'pz-locked' : ''}`}>
          <div className="pz-panel-bar">
            <span className="pz-file">{FILE_NAME[spec.language]}</span>
          </div>
          <PuzzleCode spec={spec} store={store} isDark={isDark} onEnter={onEnter} />
          {hasSlots && (
            <div className="pz-panel-tools">
              <button
                type="button"
                className="pz-tool"
                aria-label="Remove last piece"
                onClick={() => store.removeLast()}
                disabled={nothingPlaced || locked}
              >
                <Undo2 aria-hidden /> Remove
              </button>
              <button
                type="button"
                className="pz-tool"
                onClick={() => store.reset()}
                disabled={nothingPlaced || locked}
              >
                <RotateCcw aria-hidden /> Reset
              </button>
            </div>
          )}
        </div>
        {showPreview && <ResultPreview spec={spec} store={store} />}
      </div>
      {hasSlots && <TokenBank store={store} locked={locked} />}
    </div>
  )
}

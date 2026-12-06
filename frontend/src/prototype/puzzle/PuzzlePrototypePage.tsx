import { useCallback, useEffect, useMemo, useState, useSyncExternalStore } from 'react'
import { Link } from 'react-router-dom'
import { Check, Moon, RotateCcw, Sun, Undo2, X } from 'lucide-react'
import { useTheme } from '../../contexts/ThemeContext'
import PuzzleCode from './PuzzleCode'
import { PuzzleStore, parseBlanks, type Mark, type Token } from './puzzleStore'
import { cards, type ChoiceCard, type CodeCard } from './cards'
import './puzzle.css'

type Status = 'answering' | 'correct' | 'incorrect'

interface Primary {
  label: string
  enabled: boolean
  run: () => void
}

const isMac = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform)
const modKey = isMac ? '⌘' : 'Ctrl'

function useThemeValue(): { isDark: boolean; toggle: () => void } {
  const ctx = useTheme() as unknown as { theme: string; toggleTheme: () => void }
  return { isDark: ctx.theme === 'dark', toggle: ctx.toggleTheme }
}

/** Deterministic shuffle, so the bank order is stable for a card. */
function shuffled<T>(items: T[], seed: number): T[] {
  const out = [...items]
  let s = seed + 1
  const rand = () => {
    s = (s * 16807) % 2147483647
    return s / 2147483647
  }
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1))
    ;[out[i], out[j]] = [out[j], out[i]]
  }
  return out
}

function makeStore(card: CodeCard, seed: number): PuzzleStore {
  const slotSizes: Record<string, number> = {}
  for (const [id, sol] of Object.entries(card.solutions)) {
    if (Array.isArray(sol)) slotSizes[id] = sol.length
  }
  const blanks = parseBlanks(card.template, slotSizes)
  const texts: string[] = []
  for (const b of blanks) {
    const sol = card.solutions[b.id]
    if (b.kind === 'slot' && Array.isArray(sol)) texts.push(...sol)
  }
  texts.push(...(card.distractors ?? []))
  const tokens: Token[] = shuffled(texts, seed).map((text, id) => ({ id, text }))
  return new PuzzleStore(blanks, tokens)
}

function grade(card: CodeCard, store: PuzzleStore): Record<string, Mark> {
  const marks: Record<string, Mark> = {}
  for (const b of store.blanks) {
    const sol = card.solutions[b.id]
    if (b.kind === 'text') {
      const answer = store.answerText(b).trim()
      const accepted = [String(sol), ...(card.alternatives?.[b.id] ?? [])]
      marks[b.id] = accepted.includes(answer) ? 'correct' : 'incorrect'
    } else {
      const placed = (store.getSnapshot().slots[b.id] ?? []).map((id) => store.tokenText(id))
      const expected = Array.isArray(sol) ? sol : [String(sol)]
      marks[b.id] =
        placed.length === expected.length && placed.every((t, i) => t === expected[i])
          ? 'correct'
          : 'incorrect'
    }
  }
  return marks
}

function fillTemplate(card: CodeCard, store: PuzzleStore): string {
  let out = card.template
  for (const b of store.blanks) out = out.replace(`{{${b.id}}}`, () => store.answerText(b))
  return out
}

// ---------------------------------------------------------------------------

function Progress({ index, total }: { index: number; total: number }) {
  return (
    <div
      className="pz-progress"
      role="progressbar"
      aria-label="Lesson progress"
      aria-valuemin={0}
      aria-valuemax={total}
      aria-valuenow={index}
    >
      {Array.from({ length: total }, (_, i) => (
        <span key={i} className={i < index ? 'pz-seg pz-seg-done' : i === index ? 'pz-seg pz-seg-now' : 'pz-seg'} />
      ))}
    </div>
  )
}

function Prompt({ text }: { text: string }) {
  // `code` spans in prompts, without parsing HTML.
  const parts = text.split(/(`[^`]+`)/)
  return (
    <>
      {parts.map((p, i) =>
        p.startsWith('`') && p.endsWith('`') ? (
          <code key={i} className="pz-inline-code">
            {p.slice(1, -1)}
          </code>
        ) : (
          <span key={i}>{p}</span>
        ),
      )}
    </>
  )
}

function Footer({
  status,
  explanation,
  primary,
}: {
  status: Status
  explanation: string
  primary: Primary
}) {
  return (
    <footer className={`pz-footer pz-footer-${status}`}>
      <div className="pz-footer-inner">
        <div className="pz-verdict" role="status" aria-live="polite">
          {status === 'correct' && (
            <>
              <p className="pz-verdict-title">
                <Check aria-hidden className="pz-verdict-icon" /> Correct
              </p>
              <p className="pz-verdict-body">
                <Prompt text={explanation} />
              </p>
            </>
          )}
          {status === 'incorrect' && (
            <>
              <p className="pz-verdict-title">Not quite</p>
              <p className="pz-verdict-body">The marked parts need another look. Change them and check again.</p>
            </>
          )}
        </div>
        <button type="button" className="pz-primary" disabled={!primary.enabled} onClick={primary.run}>
          {primary.label}
          <kbd className="pz-kbd" aria-hidden>
            {modKey}+↵
          </kbd>
        </button>
      </div>
    </footer>
  )
}

// ---------------------------------------------------------------------------

function ChoiceStep({ card, onNext }: { card: ChoiceCard; onNext: () => void }) {
  const [selected, setSelected] = useState<number | null>(null)
  const [checked, setChecked] = useState(false)
  const status: Status = !checked ? 'answering' : selected === card.correct ? 'correct' : 'incorrect'

  const choose = useCallback((i: number) => {
    setSelected(i)
    setChecked(false)
  }, [])

  const primary: Primary = useMemo(
    () =>
      status === 'correct'
        ? { label: 'Continue', enabled: true, run: onNext }
        : { label: 'Check', enabled: selected !== null && status !== 'incorrect', run: () => setChecked(true) },
    [status, selected, onNext],
  )

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
        e.preventDefault()
        if (primary.enabled) primary.run()
        return
      }
      if (e.metaKey || e.ctrlKey || e.altKey) return
      const n = Number(e.key)
      if (status !== 'correct' && n >= 1 && n <= card.options.length) choose(n - 1)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [primary, status, card.options.length, choose])

  return (
    <>
      <section className="pz-card">
        <p className="pz-prompt">
          <Prompt text={card.prompt} />
        </p>
        <p className="pz-question" id="pz-question">
          {card.question}
        </p>
        <div className="pz-options" role="radiogroup" aria-labelledby="pz-question">
          {card.options.map((opt, i) => {
            const isSel = selected === i
            const mark = checked && isSel ? (i === card.correct ? 'correct' : 'incorrect') : ''
            return (
              <button
                key={`${i}-${opt}`}
                type="button"
                role="radio"
                aria-checked={isSel}
                disabled={status === 'correct'}
                className={`pz-option ${isSel ? 'pz-option-on' : ''} ${mark ? `pz-${mark}` : ''}`}
                onClick={() => choose(i)}
              >
                <code className="pz-option-code">{opt}</code>
                <span className="pz-option-key" aria-hidden>
                  {i + 1}
                </span>
              </button>
            )
          })}
        </div>
      </section>
      <Footer status={status} explanation={card.explanation} primary={primary} />
    </>
  )
}

function CodeStep({ card, seed, onNext }: { card: CodeCard; seed: number; onNext: () => void }) {
  const { isDark } = useThemeValue()
  const store = useMemo(() => makeStore(card, seed), [card, seed])
  const snap = useSyncExternalStore(store.subscribe, store.getSnapshot)

  const markValues = Object.values(snap.marks)
  const status: Status =
    markValues.length === 0 ? 'answering' : markValues.every((m) => m === 'correct') ? 'correct' : 'incorrect'
  const complete = store.isComplete()
  const hasSlots = store.blanks.some((b) => b.kind === 'slot')
  const used = store.usedTokenIds()

  const check = useCallback(() => store.setMarks(grade(card, store)), [card, store])

  const primary: Primary = useMemo(
    () =>
      status === 'correct'
        ? { label: 'Continue', enabled: true, run: onNext }
        : { label: 'Check', enabled: complete && status === 'answering', run: check },
    [status, complete, onNext, check],
  )

  const onEnter = useCallback(() => {
    if (primary.enabled) primary.run()
  }, [primary])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
        e.preventDefault()
        if (primary.enabled) primary.run()
        return
      }
      const typing = (e.target as HTMLElement | null)?.tagName === 'INPUT'
      if (e.key === 'Backspace' && hasSlots && !typing && status !== 'correct') {
        e.preventDefault()
        store.removeLast()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [primary, hasSlots, status, store])

  const showPreview = card.language === 'html' && status === 'correct'

  return (
    <>
      <section className={`pz-card pz-card-code ${showPreview ? 'pz-with-preview' : ''}`}>
        <p className="pz-prompt">
          <Prompt text={card.prompt} />
        </p>
        <div className="pz-workspace">
          <div className={`pz-panel ${status === 'correct' ? 'pz-locked' : ''}`}>
            <div className="pz-panel-bar">
              <span className="pz-file">{card.language === 'python' ? 'main.py' : 'index.html'}</span>
            </div>
            <PuzzleCode
              template={card.template}
              language={card.language}
              store={store}
              isDark={isDark}
              onEnter={onEnter}
            />
            {hasSlots && (
              <div className="pz-panel-tools">
                <button type="button" className="pz-tool" onClick={() => store.removeLast()} disabled={used.size === 0 || status === 'correct'}>
                  <Undo2 aria-hidden /> Remove
                </button>
                <button type="button" className="pz-tool" onClick={() => store.reset()} disabled={used.size === 0 || status === 'correct'}>
                  <RotateCcw aria-hidden /> Reset
                </button>
              </div>
            )}
          </div>
          {showPreview && (
            <div className="pz-panel pz-preview">
              <div className="pz-panel-bar">
                <span className="pz-file">Result</span>
              </div>
              <iframe
                title="Result of your HTML"
                sandbox=""
                srcDoc={`<!doctype html><meta charset="utf-8"><style>body{font:16px/1.5 system-ui,sans-serif;margin:16px;color:#111}</style>${fillTemplate(card, store)}`}
              />
            </div>
          )}
        </div>
        {hasSlots && (
          <div className="pz-bank" aria-label="Pieces to place">
            {store.tokens.map((t) => {
              const isUsed = used.has(t.id)
              return (
                <button
                  key={t.id}
                  type="button"
                  className={`pz-token ${isUsed ? 'pz-token-used' : ''}`}
                  // aria-disabled, not disabled: a disabled button drops keyboard focus.
                  aria-disabled={isUsed || status === 'correct'}
                  aria-label={isUsed ? `${t.text.trim()} (placed)` : `Place ${t.text.trim()}`}
                  onClick={() => {
                    if (!isUsed) store.place(t.id)
                  }}
                >
                  {t.text.trim()}
                </button>
              )
            })}
          </div>
        )}
      </section>
      <Footer status={status} explanation={card.explanation} primary={primary} />
    </>
  )
}

function Finished({ total, onRestart }: { total: number; onRestart: () => void }) {
  return (
    <section className="pz-card pz-finished">
      <p className="pz-finished-mark" aria-hidden>
        {'>>>'}
      </p>
      <h1 className="pz-finished-title">Lesson complete</h1>
      <p className="pz-finished-body">You worked through all {total} cards.</p>
      <button type="button" className="pz-primary" onClick={onRestart}>
        Start over
      </button>
    </section>
  )
}

export default function PuzzlePrototypePage() {
  const { isDark, toggle } = useThemeValue()
  const [index, setIndex] = useState(0)
  const next = useCallback(() => setIndex((i) => i + 1), [])
  const card = cards[index]

  return (
    <div className="pz-root">
      <header className="pz-header">
        <Link to="/" className="pz-icon-btn" aria-label="Leave the lesson">
          <X aria-hidden />
        </Link>
        <Progress index={index} total={cards.length} />
        <button type="button" className="pz-icon-btn" onClick={toggle} aria-label={isDark ? 'Use light theme' : 'Use dark theme'}>
          {isDark ? <Sun aria-hidden /> : <Moon aria-hidden />}
        </button>
      </header>
      <main className="pz-main">
        {!card ? (
          <Finished total={cards.length} onRestart={() => setIndex(0)} />
        ) : card.kind === 'choice' ? (
          <ChoiceStep key={index} card={card} onNext={next} />
        ) : (
          <CodeStep key={index} card={card} seed={index} onNext={next} />
        )}
      </main>
    </div>
  )
}

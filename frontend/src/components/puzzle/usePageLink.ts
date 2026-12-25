import { useCallback, useMemo, useState, useSyncExternalStore } from 'react'
import type { CodeSelection } from './linkMarks'
import { elementAtCode, elementFor, fillSource, linkPage, type PageElement, type PageLink } from './pageLink'
import { labelFor, plainText, runOnSentence, sentenceFor, untaggedSentence, type Sentence } from './pageSentence'
import type { PuzzleStore } from './puzzleStore'
import type { PuzzleSpec } from './types'

export interface LinkedPuzzle {
  link: PageLink
  /** The selected element; null when the code has none. */
  element: PageElement | null
  selection: CodeSelection | null
  sentence: Sentence | null
  /** What a screen reader is told; '' until the learner has changed or picked something. */
  spoken: string
  pick: (element: PageElement) => void
  pickInCode: (at: number, line: { from: number; to: number }) => void
}

interface Shown {
  store: PuzzleStore
  /** What each gap holds, in template order. */
  answers: readonly string[]
  /** The gap that changed last; null at the start and after Start over. */
  changed: string | null
  /** The element the learner picked since then. */
  picked: string | null
  /** Something has happened that is worth saying aloud. */
  used: boolean
}

const start = (store: PuzzleStore, answers: readonly string[]): Shown => ({
  store,
  answers,
  changed: null,
  picked: null,
  used: false,
})

const SPOKEN_WORDS = 40

/**
 * "List item, “Lentil”, 2 of 3.": which element is shown. The place among the others keeps two
 * picks in a row from reading the same, which a screen reader would pass over in silence.
 */
function named(element: PageElement, elements: readonly PageElement[]): string {
  const words = element.nodes
    .map((n) => (n.localName === 'img' ? n.getAttribute('alt') : n.textContent) ?? '')
    .join(' ')
    .replace(/\s+/g, ' ')
    .trim()
  const cut = words.length > SPOKEN_WORDS ? `${words.slice(0, SPOKEN_WORDS)}…` : words
  const place = `${elements.indexOf(element) + 1} of ${elements.length}`
  return `${labelFor(element.name)}${cut ? `, “${cut}”` : ''}, ${place}. `
}

/**
 * An HTML puzzle's code read as a page, and the element shown in both. After an edit that is
 * the element the edit was about; a pick by the learner lasts until the next edit.
 * Returns null when off.
 */
export function usePageLink(spec: PuzzleSpec, store: PuzzleStore, on: boolean): LinkedPuzzle | null {
  useSyncExternalStore(store.subscribe, store.getSnapshot)
  const answers = store.blanks.map((b) => store.answerText(b))
  const [stored, setShown] = useState(() => start(store, answers))
  let shown = stored
  if (shown.store !== store) {
    shown = start(store, answers)
    setShown(shown)
  } else if (on) {
    const at = answers.findIndex((a, i) => a !== stored.answers[i])
    if (at !== -1) {
      const changed = answers.every((a) => a === '') ? null : store.blanks[at].id
      shown = { store, answers, changed, picked: null, used: true }
      setShown(shown)
    }
  }

  const held = shown.answers
  const link = useMemo(() => {
    if (!on) return null
    const byId = new Map(store.blanks.map((b, i) => [b.id, held[i]]))
    return linkPage(fillSource(spec.template, (id) => byId.get(id) ?? ''))
  }, [on, spec.template, store, held])

  const picked = link?.elements.find((e) => e.key === shown.picked) ?? null
  const { changed, used } = shown
  const element = useMemo(
    () => picked ?? (link && elementFor(link, changed)),
    [picked, link, changed],
  )
  const selection = useMemo(() => (link && element ? { link, element } : null), [link, element])
  const sentence = useMemo(() => {
    if (!link) return null
    if (!picked) {
      const early = runOnSentence(link)
      if (early) return early
    }
    return element ? sentenceFor(link, element) : untaggedSentence(link)
  }, [link, picked, element])

  const pick = useCallback((e: PageElement) => setShown((s) => ({ ...s, picked: e.key, used: true })), [])
  const pickInCode = useCallback(
    (at: number, line: { from: number; to: number }) => {
      const e = link && elementAtCode(link, at, line)
      if (e) pick(e)
    },
    [link, pick],
  )

  if (!link) return null
  const said = sentence ? plainText(sentence) : ''
  // After an edit the sentence says it all; with none to say, the outline still has a name.
  const who = picked ?? (said ? null : element)
  const spoken = used ? `${who ? named(who, link.elements) : ''}${said}`.trim() : ''
  return { link, element, selection, sentence, spoken, pick, pickInCode }
}

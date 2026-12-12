import { useCallback, useLayoutEffect, useRef, useState } from 'react'
import { applySuggestion, suggestionState } from './applySuggestion'
import type { ApplyTarget } from './applySuggestion'
import type { SuggestedFile } from './types'

// What an Apply did: replaced a file (Undo puts `content` back) or created one (no Undo).
type Applied = { kind: 'replaced'; fileId: number; content: string } | { kind: 'added'; name: string }

export type SuggestionView = { applied: boolean; undoable: boolean; error: string | null }

const keyOf = (messageId: number, s: SuggestedFile) => `${messageId}:${s.name.toLowerCase()}`

function without<T>(map: Record<string, T>, key: string): Record<string, T> {
  if (!(key in map)) return map
  const next = { ...map }
  delete next[key]
  return next
}

// The Undo records and refusal sentences of every card, shared by the cards and the review tab.
// Kept for this page visit only, as the spec says.
export function useSuggestionApply(p: ApplyTarget) {
  const [records, setRecords] = useState<Record<string, Applied>>({})
  const [errors, setErrors] = useState<Record<string, string>>({})
  const latest = useRef(p)
  const inFlight = useRef(new Set<string>())

  // Apply matches against the files as they are when it runs, not as a card last rendered them.
  useLayoutEffect(() => {
    latest.current = p
  })

  // Resolves true once the suggestion is in the project; false when it was refused, or ignored
  // because the same card is already applying it.
  const apply = useCallback(async (messageId: number, s: SuggestedFile): Promise<boolean> => {
    const key = keyOf(messageId, s)
    if (inFlight.current.has(key)) return false
    inFlight.current.add(key)
    setErrors((current) => without(current, key))
    try {
      const result = await applySuggestion(latest.current, s)
      if (!result.ok) {
        setErrors((current) => ({ ...current, [key]: result.error }))
        return false
      }
      const name = s.name.toLowerCase()
      const record: Applied = result.undo
        ? { kind: 'replaced', fileId: result.undo.fileId, content: result.undo.content }
        : { kind: 'added', name }
      setRecords((current) => {
        // Undo is offered until the file is next applied to, from this card or any other.
        const next: Record<string, Applied> = {}
        for (const [other, value] of Object.entries(current)) {
          // A replaced file is known by its id; an added one only by its name.
          const sameFile =
            value.kind === 'added'
              ? value.name === name
              : record.kind === 'replaced' && value.fileId === record.fileId
          if (other !== key && !sameFile) next[other] = value
        }
        next[key] = record
        return next
      })
      return true
    } finally {
      inFlight.current.delete(key)
    }
  }, [])

  const undo = useCallback(
    (messageId: number, s: SuggestedFile) => {
      const key = keyOf(messageId, s)
      const record = records[key]
      if (!record || record.kind !== 'replaced') return
      latest.current.edit(record.fileId, record.content)
      setRecords((current) => without(current, key))
    },
    [records],
  )

  const { files } = p
  const stateOf = useCallback(
    (messageId: number, s: SuggestedFile): SuggestionView => {
      const key = keyOf(messageId, s)
      const record = records[key]
      const error = errors[key] ?? null
      if (record?.kind === 'replaced' && files.some((f) => f.id === record.fileId)) {
        return { applied: true, undoable: true, error }
      }
      if (record?.kind === 'added' && suggestionState(files, s) === 'same') {
        return { applied: true, undoable: false, error }
      }
      return { applied: false, undoable: false, error }
    },
    [records, errors, files],
  )

  return { stateOf, apply, undo }
}

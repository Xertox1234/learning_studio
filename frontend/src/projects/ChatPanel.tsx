import { useEffect, useId, useRef, useState } from 'react'
import type { FormEvent, KeyboardEvent } from 'react'
import { Link } from 'react-router-dom'
import SuggestionCard from './SuggestionCard'
import { suggestionState } from './applySuggestion'
import type { ProjectFile, SuggestedFile } from './types'
import type { useProjectChat } from './useProjectChat'
import type { useSuggestionApply } from './useSuggestionApply'

const button =
  'min-h-11 rounded-lg bg-wash px-3 py-1 text-sm font-medium text-strong transition-colors hover:bg-wash-strong focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus disabled:opacity-50'

const FAILED = 'The AI could not answer that. Try again in a moment.'

type Props = {
  chat: ReturnType<typeof useProjectChat>
  files: ProjectFile[]
  // The panel ignores what apply resolves to; the card reads the outcome from stateOf.
  suggestions: Omit<ReturnType<typeof useSuggestionApply>, 'apply'> & {
    apply: (messageId: number, file: SuggestedFile) => Promise<unknown>
  }
  canUseAi: boolean
  onReview: (messageId: number, file: SuggestedFile) => void
}

export default function ChatPanel({ chat, files, suggestions, canUseAi, onReview }: Props) {
  const inputId = useId()
  const [draft, setDraft] = useState('')
  const scrollRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLTextAreaElement>(null)
  // The textarea loses focus while it is disabled for the wait; it gets it back afterwards.
  const refocus = useRef(false)

  const { status, messages, remaining, waiting, slow, error } = chat
  const disabled = waiting || status !== 'ready'

  useEffect(() => {
    const el = scrollRef.current
    if (el) el.scrollTop = el.scrollHeight
  }, [messages.length, status, waiting, error])

  useEffect(() => {
    if (!disabled && refocus.current) {
      refocus.current = false
      inputRef.current?.focus()
    }
  }, [disabled])

  async function submit() {
    const text = draft
    if (disabled || !text.trim()) return
    refocus.current = true
    setDraft('')
    const sent = await chat.send(text.trim())
    if (!sent) setDraft(text)
  }

  function onKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key !== 'Enter' || event.shiftKey || event.nativeEvent.isComposing) return
    event.preventDefault()
    void submit()
  }

  function onSubmit(event: FormEvent) {
    event.preventDefault()
    void submit()
  }

  let statusText = ''
  if (status === 'loading') statusText = 'Loading the conversation…'
  else if (waiting) statusText = slow ? 'Thinking… This can take up to a minute.' : 'Thinking…'

  return (
    <section aria-labelledby={`${inputId}-heading`} className="flex h-full min-h-0 flex-col bg-panel">
      <div className="flex items-center justify-between gap-2 border-b border-edge px-2 py-2">
        <h2 id={`${inputId}-heading`} className="px-2 py-1 text-sm font-semibold text-strong">
          AI help
        </h2>
        {remaining !== null && <span className="px-2 text-xs text-muted">{remaining} left</span>}
      </div>

      <div ref={scrollRef} className="min-h-0 flex-1 overflow-y-auto p-2">
        <div role="log" aria-live="polite" aria-label="Conversation" className="space-y-4">
          {status === 'ready' && messages.length === 0 && (
            <p className="text-sm text-muted">
              Ask for a change or an explanation. Nothing changes until you press Apply.
            </p>
          )}
          {messages.map((message) => (
            <div key={message.id} className="space-y-2">
              <p className="whitespace-pre-wrap break-words text-sm text-strong">
                <span className="font-semibold">You:</span> <span>{message.question}</span>
              </p>
              {message.status === 'failed' && <p className="text-sm text-muted">{FAILED}</p>}
              {message.status === 'answered' && (
                <>
                  {message.say && (
                    <p className="whitespace-pre-wrap break-words text-sm text-default">{message.say}</p>
                  )}
                  {message.files.length > 0 && (
                    <ul className="space-y-2">
                      {message.files.map((file) => (
                        <li key={file.name.toLowerCase()}>
                          <SuggestionCard
                            file={file}
                            state={suggestionState(files, file)}
                            view={suggestions.stateOf(message.id, file)}
                            onReview={() => onReview(message.id, file)}
                            onApply={() => void suggestions.apply(message.id, file)}
                            onUndo={() => suggestions.undo(message.id, file)}
                          />
                        </li>
                      ))}
                    </ul>
                  )}
                </>
              )}
            </div>
          ))}
        </div>
        <p role="status" className="mt-2 text-sm text-muted empty:mt-0">
          {statusText}
        </p>
        {status === 'error' && (
          <p role="alert" className="mt-2 text-sm text-danger">
            AI help could not be loaded. Reload the page to try again.
          </p>
        )}
        {error !== null && (
          <p role="alert" className="mt-2 text-sm text-danger">
            {error}
          </p>
        )}
      </div>

      {canUseAi ? (
        <form onSubmit={onSubmit} className="flex items-end gap-2 border-t border-edge p-2">
          <label htmlFor={inputId} className="sr-only">
            Ask about your project
          </label>
          <textarea
            id={inputId}
            ref={inputRef}
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            onKeyDown={onKeyDown}
            disabled={disabled}
            maxLength={2000}
            rows={2}
            placeholder="Ask about your project…"
            className="min-h-11 min-w-0 flex-1 resize-none rounded-lg border border-edge bg-panel px-2 py-1 text-sm text-strong focus-visible:outline-2 focus-visible:outline-focus disabled:opacity-50"
          />
          <button type="submit" disabled={disabled} className={button}>
            Send
          </button>
        </form>
      ) : (
        <div className="flex flex-wrap items-center gap-2 border-t border-edge p-2">
          <p className="text-sm text-default">AI help is part of a subscription.</p>
          <Link
            to="/subscribe"
            className="inline-flex min-h-11 items-center rounded-lg bg-wash px-3 text-sm font-medium text-strong hover:bg-wash-strong focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
          >
            Subscribe
          </Link>
        </div>
      )}
    </section>
  )
}

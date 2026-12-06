import { useEffect, useRef, useState } from 'react'
import { Lightbulb } from 'lucide-react'
import { sanitizeRich } from '../../utils/sanitize'

export interface AuthorHint {
  title?: string
  content: string
  /** Shown as written: for hints that quote code with `<` or `{{BLANK_1}}`. */
  plain?: boolean
}

/**
 * The author's own hints, for steps the generated puzzle hints can't serve
 * (free-code steps, quizzes). Revealed one at a time on request: no timers,
 * nothing shown unasked, no levels. Goes when those surfaces are rebuilt.
 */
export default function AuthorHints({ hints }: { hints: readonly AuthorHint[] }) {
  const [shown, setShown] = useState(0)
  // The last hint's button disappears when pressed; focus goes to that hint.
  const lastItem = useRef<HTMLLIElement>(null)
  const focusLast = useRef(false)
  useEffect(() => {
    if (!focusLast.current) return
    focusLast.current = false
    lastItem.current?.focus()
  }, [shown])
  if (hints.length === 0) return null

  return (
    <section className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-4">
      {/* Always rendered, so screen readers announce the first hint too. */}
      <ol className="space-y-3 mb-3 empty:mb-0" aria-live="polite">
          {hints.slice(0, shown).map((hint, i) => (
            <li
              key={i}
              ref={i === shown - 1 ? lastItem : undefined}
              tabIndex={-1}
              className="text-sm text-slate-700 dark:text-slate-300 focus:outline-none"
            >
              {hint.title && <h4 className="font-semibold text-slate-900 dark:text-slate-100 mb-1">{hint.title}</h4>}
              {hint.plain ? (
                <p className="whitespace-pre-wrap">{hint.content}</p>
              ) : (
                <div
                  className="prose prose-sm dark:prose-invert max-w-none"
                  dangerouslySetInnerHTML={{ __html: sanitizeRich(hint.content) }}
                />
              )}
            </li>
          ))}
      </ol>
      {shown < hints.length && (
        <button
          type="button"
          onClick={(e) => {
            if (shown + 1 === hints.length && document.activeElement === e.currentTarget) {
              focusLast.current = true
            }
            setShown((n) => n + 1)
          }}
          className="inline-flex items-center gap-2 rounded-full border border-slate-300 dark:border-slate-600 px-4 py-2 text-sm font-semibold text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-500"
        >
          <Lightbulb className="w-4 h-4" aria-hidden />
          Show a hint
        </button>
      )}
    </section>
  )
}

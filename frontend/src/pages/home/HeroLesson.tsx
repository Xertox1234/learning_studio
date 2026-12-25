import { useEffect, useId, useRef, useState } from 'react'
import type { KeyboardEvent } from 'react'
import { fromTapBuildBlock } from '../../components/puzzle'
import type { PuzzleSpec } from '../../components/puzzle'
import PuzzleStep from '../../components/step-player/PuzzleStep'
import '../../components/step-player/step-player.css'

interface Sample {
  id: string
  name: string
  title: string
  spec: PuzzleSpec
}

/** A sample card, written the way a lesson's tap-to-build block is stored. */
function sample(id: string, name: string, title: string, block: Parameters<typeof fromTapBuildBlock>[0]): Sample {
  const parsed = fromTapBuildBlock(block)
  if (!parsed.ok) throw new Error(`Landing sample "${id}": ${parsed.error}`)
  return { id, name, title, spec: parsed.spec }
}

// Real, runnable snippets with one gap each: the kind of card a lesson shows.
const SAMPLES: Sample[] = [
  sample('python', 'Python', 'Print the last item on the list.', {
    language: 'python',
    template: 'groceries = ["milk", "eggs", "rice"]\nlast = groceries[{{SLOT_1}}]\nprint(last)',
    solutions: { '1': ['-1'] },
    distractors: ['0', '3'],
    explanation: 'A negative index counts from the end, so `-1` is always the last item.',
    expected_output: 'rice',
  }),
  sample('javascript', 'JavaScript', 'Add up every price in the cart.', {
    language: 'javascript',
    template: 'const prices = [4, 9, 12]\nconst total = prices.{{SLOT_1}}((sum, p) => sum + p, 0)\nconsole.log(total)',
    solutions: { '1': ['reduce'] },
    distractors: ['map', 'filter'],
    explanation: '`reduce` walks the list and keeps a running total as it goes.',
    expected_output: '25',
  }),
  sample('html', 'HTML', 'Make the button send the form.', {
    language: 'html',
    template: '<form action="/save">\n  <input name="title">\n  <button type={{SLOT_1}}>Save</button>\n</form>',
    solutions: { '1': ['"submit"'] },
    distractors: ['"reset"', '"link"'],
    explanation: 'A `submit` button sends the form it sits inside.',
  }),
]

/**
 * The lesson editor itself, on the landing page: the same card, piece bank,
 * Hint and Check footer a lesson uses, with sample puzzles a visitor can solve.
 * Nothing is saved or sent.
 */
export default function HeroLesson() {
  const [active, setActive] = useState(0)
  const baseId = useId()
  const current = SAMPLES[active]

  // Continue swaps the card, and the button that had focus goes with it: focus moves to the
  // new sample's tab, so a keyboard or screen-reader user is told which card they are now on.
  const focusTab = useRef(false)
  useEffect(() => {
    if (!focusTab.current) return
    focusTab.current = false
    document.getElementById(`${baseId}-tab-${active}`)?.focus()
  }, [active, baseId])

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const last = SAMPLES.length - 1
    const targets: Record<string, number> = {
      ArrowRight: active === last ? 0 : active + 1,
      ArrowLeft: active === 0 ? last : active - 1,
      Home: 0,
      End: last,
    }
    const next = targets[event.key]
    if (next === undefined) return
    event.preventDefault()
    setActive(next)
    document.getElementById(`${baseId}-tab-${next}`)?.focus()
  }

  return (
    <div className="lp-demo">
      <div className="lp-demo__tabs" role="tablist" aria-label="Try a lesson card" onKeyDown={onKeyDown}>
        {SAMPLES.map((s, i) => (
          <button
            key={s.id}
            type="button"
            role="tab"
            id={`${baseId}-tab-${i}`}
            aria-selected={i === active}
            aria-controls={`${baseId}-panel`}
            tabIndex={i === active ? 0 : -1}
            className="lp-demo__tab"
            onClick={() => setActive(i)}
          >
            {s.name}
          </button>
        ))}
      </div>
      <div
        className="sp-player lp-live"
        role="tabpanel"
        id={`${baseId}-panel`}
        aria-labelledby={`${baseId}-tab-${active}`}
      >
        <div className="sp-stage">
          <PuzzleStep
            key={current.id}
            spec={current.spec}
            title={current.title}
            isDark
            shortcuts={false}
            linked={false}
            onNext={() => {
              focusTab.current = true
              setActive((active + 1) % SAMPLES.length)
            }}
          />
        </div>
      </div>
    </div>
  )
}

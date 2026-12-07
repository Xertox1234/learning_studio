import { useState } from 'react'
import { EXPRESSIONS, type Expression, GESTURES, type GestureRequest, TutorAvatar } from '../components/tutor'

const LABELS: Record<string, string> = {
  happy_hop: 'happy hop',
  turn_point_up: 'turn and point up',
}

const label = (name: string): string => LABELS[name] ?? name

const chip =
  'rounded-md border px-3 py-1.5 text-sm border-[var(--t-chip-edge)] bg-[var(--t-chip)] text-[var(--t-text-strong)] ' +
  'aria-pressed:border-[var(--t-accent)] aria-pressed:bg-[var(--t-accent)] aria-pressed:text-[var(--t-on-accent)]'

/** A test bench for the tutor robot: every expression and gesture, one click each. */
export default function TutorAvatarDemoPage() {
  const [expression, setExpression] = useState<Expression>('neutral')
  const [gesture, setGesture] = useState<GestureRequest | undefined>()
  const [speaking, setSpeaking] = useState(false)

  return (
    <div className="mx-auto flex max-w-4xl flex-col gap-6 p-6 md:flex-row">
      <TutorAvatar expression={expression} gesture={gesture} speaking={speaking ? 1 : 0} />
      <div className="flex flex-col gap-5">
        <h1 className="text-xl font-semibold text-[var(--t-text-strong)]">Tutor robot test bench</h1>
        <section aria-labelledby="tutor-demo-expressions" className="flex flex-col gap-2">
          <h2 id="tutor-demo-expressions" className="text-sm font-medium text-[var(--t-muted)]">
            Expression
          </h2>
          <div className="flex flex-wrap gap-2">
            {EXPRESSIONS.map((name) => (
              <button
                key={name}
                type="button"
                className={chip}
                aria-pressed={expression === name}
                onClick={() => setExpression(name)}
              >
                {label(name)}
              </button>
            ))}
          </div>
        </section>
        <section aria-labelledby="tutor-demo-gestures" className="flex flex-col gap-2">
          <h2 id="tutor-demo-gestures" className="text-sm font-medium text-[var(--t-muted)]">
            Gesture
          </h2>
          <div className="flex flex-wrap gap-2">
            {GESTURES.map((name) => (
              <button
                key={name}
                type="button"
                className={chip}
                onClick={() => setGesture((previous) => ({ name, id: (previous?.id ?? 0) + 1 }))}
              >
                {label(name)}
              </button>
            ))}
          </div>
        </section>
        <button type="button" className={`${chip} self-start`} aria-pressed={speaking} onClick={() => setSpeaking((on) => !on)}>
          Speaking pulse
        </button>
      </div>
    </div>
  )
}

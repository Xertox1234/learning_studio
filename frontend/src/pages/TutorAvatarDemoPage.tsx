import { useState } from 'react'
import {
  type Character,
  CHARACTERS,
  CHARACTER_SPECS,
  EXPRESSIONS,
  type Expression,
  type GestureRequest,
  TutorAvatar,
} from '../components/tutor'
import StepPlayer from '../components/step-player/StepPlayer'
import { lessonCards, type LessonBlock } from '../components/step-player/lessonCards'

const LABELS: Record<string, string> = {
  happy_hop: 'happy hop',
  turn_point_up: 'turn and point up',
  robot: 'Robot',
  floater: 'Floater',
  orb: 'Orb',
  shard: 'Shard',
  joe: 'Joe',
}

const label = (name: string): string => LABELS[name] ?? name

// Sample cards, not a lesson from the database: one to read, one to answer, one to fill in.
const SAMPLE_CARDS = lessonCards([
  { type: 'text', value: 'Functions start with def.', id: 'demo-read' },
  {
    type: 'quiz',
    id: 'demo-quiz',
    value: {
      question: 'Which keyword defines a function?',
      options: ['function', 'def'],
      correct_answer: 1,
      explanation: '<p><code>def</code> is short for define.</p>',
    },
  },
  {
    type: 'fill_blank_code',
    id: 'demo-puzzle',
    value: {
      title: 'Greet',
      template: 'def greet(name):\n    return {{BLANK_1}}',
      solutions: { '1': 'name' },
      ai_hints: { '1': '`name` is the parameter.' },
    },
  },
])

const renderReading = (blocks: LessonBlock[]) =>
  blocks.map((block, index) => <p key={index}>{String(block.value)}</p>)

const chip =
  'rounded-md border px-3 py-1.5 text-sm border-[var(--t-chip-edge)] bg-[var(--t-chip)] text-[var(--t-text-strong)] ' +
  'aria-pressed:border-[var(--t-accent)] aria-pressed:bg-[var(--t-accent)] aria-pressed:text-[var(--t-on-accent)]'

/** A test bench for the tutor robots: every character, expression and gesture, one click each. */
export default function TutorAvatarDemoPage() {
  const [character, setCharacter] = useState<Character>('robot')
  const [expression, setExpression] = useState<Expression>('neutral')
  const [gesture, setGesture] = useState<GestureRequest | undefined>()
  const [speaking, setSpeaking] = useState(false)
  // The glow slider: undefined keeps the character's own strength (shipped in avatarScene's KITS).
  const [glow, setGlow] = useState<number | undefined>()
  // The live robot's own strength: undefined while it loads, null when it has no glow.
  const [ownGlow, setOwnGlow] = useState<number | null | undefined>()
  // Counts restarts: a new key starts the sample lesson again from its first card.
  const [run, setRun] = useState(0)

  return (
    <>
      <div className="mx-auto flex max-w-4xl flex-col gap-6 p-6 md:flex-row">
        <div className="flex w-full max-w-[360px] flex-col gap-4">
          <TutorAvatar
            character={character}
            expression={expression}
            gesture={gesture}
            speaking={speaking ? 1 : 0}
            glow={glow}
            onGlow={(strength) => setOwnGlow(strength ?? null)}
          />
          <div className="flex items-center gap-3">
            {/* As wide as the robot's stand in a lesson's footer (.sp-tutor-slot). */}
            <TutorAvatar
              className={`${character === 'floater' ? '!w-[112px]' : '!w-[84px]'} shrink-0`}
              framing="bust"
              character={character}
              expression={expression}
              gesture={gesture}
              glow={glow}
              label={`${label(character)}, at the size used in a lesson`}
            />
            <p className="text-sm text-[var(--t-muted)]">The size used in a lesson</p>
          </div>
        </div>
        <div className="flex flex-col gap-5">
          <h1 className="text-xl font-semibold text-[var(--t-text-strong)]">Tutor robot test bench</h1>
          <section aria-labelledby="tutor-demo-characters" className="flex flex-col gap-2">
            <h2 id="tutor-demo-characters" className="text-sm font-medium text-[var(--t-muted)]">
              Character
            </h2>
            <div className="flex flex-wrap gap-2">
              {CHARACTERS.map((name) => (
                <button
                  key={name}
                  type="button"
                  className={chip}
                  aria-pressed={character === name}
                  onClick={() => {
                    setCharacter(name)
                    // A gesture belongs to the robot it was asked of.
                    setGesture(undefined)
                    // So does a glow strength: the next robot starts at its own.
                    setGlow(undefined)
                    setOwnGlow(undefined)
                  }}
                >
                  {label(name)}
                </button>
              ))}
            </div>
          </section>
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
              {CHARACTER_SPECS[character].gestures.map((name) => (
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
          <section aria-labelledby="tutor-demo-glow" className="flex flex-col gap-2">
            <h2 id="tutor-demo-glow" className="text-sm font-medium text-[var(--t-muted)]">
              Glow
            </h2>
            {ownGlow === undefined || ownGlow === null ? (
              <p className="text-sm text-[var(--t-muted)]">
                {ownGlow === null ? `${label(character)} has no glow.` : 'Loading the live robot…'}
              </p>
            ) : (
              <div className="flex flex-wrap items-center gap-3">
                <input
                  type="range"
                  min={0}
                  max={1.2}
                  step={0.05}
                  value={glow ?? ownGlow}
                  onChange={(event) => setGlow(Number(event.target.value))}
                  aria-label="Glow strength"
                  className="w-48 accent-[var(--t-accent)]"
                />
                <span className="w-10 text-sm tabular-nums text-[var(--t-text-strong)]">
                  {(glow ?? ownGlow).toFixed(2)}
                </span>
                <button
                  type="button"
                  className={chip}
                  disabled={glow === undefined || glow === ownGlow}
                  onClick={() => setGlow(undefined)}
                >
                  Reset to {ownGlow.toFixed(2)}
                </button>
              </div>
            )}
          </section>
          <button type="button" className={`${chip} self-start`} aria-pressed={speaking} onClick={() => setSpeaking((on) => !on)}>
            Speaking pulse
          </button>
        </div>
      </div>
      <section aria-labelledby="tutor-demo-lesson" className="border-t border-[var(--t-chip-edge)]">
        <div className="mx-auto flex max-w-4xl flex-wrap items-center gap-3 p-6">
          <h2 id="tutor-demo-lesson" className="text-sm font-medium text-[var(--t-muted)]">
            In a lesson footer (sample cards, no tutor chat)
          </h2>
          <button type="button" className={chip} onClick={() => setRun((count) => count + 1)}>
            Start again
          </button>
        </div>
        <StepPlayer
          key={run}
          cards={SAMPLE_CARDS}
          renderReading={renderReading}
          onExit={() => setRun((count) => count + 1)}
          tutorCharacter={character}
          lessonTitle="Sample lesson"
        />
      </section>
    </>
  )
}

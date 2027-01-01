// Waiting that can be stopped and hurried: everything in a session that takes time waits here, so
// that one pause stops all of it.

export interface Clock {
  readonly paused: boolean
  /** Settles after this long, not counting pauses: true when the learner hurried it. */
  wait(ms: number): Promise<boolean>
  pause(): void
  resume(): void
  /** Ends every wait running now. Does nothing while paused. */
  hurry(): void
  /** Called at each pause and each resume. Returns the way to stop being told. */
  watch(told: (paused: boolean) => void): () => void
}

interface Wait {
  left: number
  since: number
  timer: number
  end(hurried: boolean): void
}

export function createClock(): Clock {
  const waits = new Set<Wait>()
  const watchers = new Set<(paused: boolean) => void>()
  let paused = false

  const run = (wait: Wait): void => {
    wait.since = performance.now()
    wait.timer = window.setTimeout(() => wait.end(false), wait.left)
  }
  const set = (value: boolean): void => {
    if (value === paused) return
    paused = value
    for (const wait of waits) {
      if (paused) {
        window.clearTimeout(wait.timer)
        wait.left -= performance.now() - wait.since
      } else run(wait)
    }
    for (const told of [...watchers]) told(paused)
  }

  return {
    get paused() {
      return paused
    },
    wait: (ms) =>
      new Promise((resolve) => {
        const wait: Wait = {
          left: ms,
          since: 0,
          timer: 0,
          end(hurried) {
            window.clearTimeout(wait.timer)
            waits.delete(wait)
            resolve(hurried)
          },
        }
        waits.add(wait)
        if (!paused) run(wait)
      }),
    pause: () => set(true),
    resume: () => set(false),
    hurry() {
      if (!paused) for (const wait of [...waits]) wait.end(true)
    },
    watch(told) {
      watchers.add(told)
      return () => watchers.delete(told)
    },
  }
}

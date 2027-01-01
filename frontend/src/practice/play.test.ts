import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import cafe from '../../../content/practice/moon-cafe/session.json'
import { createClock } from './clock'
import { type AppLink, play, type Tools } from './play'
import type { Line, Session } from './script'

// jsdom lays nothing out, and a range in its frames has no box to ask for.
vi.mock('./pageFrame', async (importActual) => {
  const actual = await importActual<typeof import('./pageFrame')>()
  return {
    ...actual,
    createPageFrame: (...given: Parameters<typeof actual.createPageFrame>) => ({
      ...actual.createPageFrame(...given),
      boxOf: () => new DOMRect(),
    }),
    rangeOf: () => null,
  }
})

const html = readFileSync(resolve(__dirname, '../../practice.html'), 'utf8')
const words = (line: { say: string }): string => line.say.replaceAll('*', '')

/** Moon Café with recordings that are never fetched. */
function session(): Session {
  const made = structuredClone(cafe) as unknown as Session
  made.pictures = { 'moon.webp': '/media/moon.webp' }
  const fill = (value: unknown): void => {
    if (!value || typeof value !== 'object') return
    if ('say' in value) Object.assign(value, { audio: '/media/a.mp3', duration: 1, mouth: [] } satisfies Partial<Line>)
    Object.values(value).forEach(fill)
  }
  fill([made.parts, made.end])
  return made
}

let said: string[]
let shown: string[]
let events: string[]
let app: AppLink
let tools: Tools
/** Holds the line that has these words until it is let go. */
let hold: { words: string; go?: () => void } | null

const $ = <T extends HTMLElement>(selector: string): T => document.querySelector<T>(selector)!
const until = (happened: () => unknown): Promise<unknown> => vi.waitFor(() => expect(happened()).toBeTruthy(), { timeout: 3000, interval: 2 })
const start = (): void => $('#start').click()
const press = async (name: string): Promise<void> => {
  const find = () => [...document.querySelectorAll<HTMLElement>('#app button')].find((b) => b.getAttribute('aria-label') === name)
  await until(find)
  find()!.click()
}
const heard = (text: string) => until(() => said.some((line) => line.startsWith(text)))
const playRight = async (from = 0): Promise<void> => {
  if (from < 1) await press('Put <br> in the gap')
  if (from < 2) await press('Cross it out')
  await heard('Be calm')
  document.querySelectorAll<HTMLElement>('#code .t')[3].click()
}

beforeEach(() => {
  document.documentElement.innerHTML = html.slice(html.indexOf('<head>'), html.lastIndexOf('<script'))
  said = []
  shown = []
  events = []
  hold = null
  app = {
    part: (solved, firstTime) => events.push(`part ${solved} ${firstTime}`),
    finished: (firstTime) => events.push(`finished ${firstTime}`),
    close: () => events.push('close'),
    sound: (on) => events.push(`sound ${on}`),
  }
  const clock = createClock()
  tools = {
    clock: { ...clock, get paused() { return clock.paused }, wait: async () => false },
    voice: {
      unlock: vi.fn(), prepare: vi.fn(), setSound: vi.fn(), mouth: () => [0, 0],
      async say(line) {
        said.push(words(line))
        shown.push($('#say').textContent!)
        if (hold && words(line).startsWith(hold.words)) await new Promise<void>((resolve) => (hold!.go = resolve))
      },
    },
    effects: { unlock: async () => {}, play: vi.fn(), setSound: vi.fn() },
    cast: { call: vi.fn(async () => {}), enter: vi.fn(async () => {}), act: vi.fn(), look: vi.fn() },
  }
})

describe('a session', () => {
  it('shows its cover and waits for the tap', async () => {
    void play(session(), { solved: 0, firstTime: 0 }, app, tools)
    expect($('#cover h1').textContent).toBe('Opening night at Moon Café')
    expect($('#cover p').textContent).toContain('Three quick jobs')
    await new Promise((resolve) => setTimeout(resolve, 20))
    expect(said).toEqual([])
    start()
    expect(tools.voice.unlock).toHaveBeenCalled()
    await heard('Welcome')
    expect($('#cover').hidden).toBe(true)
  })

  it('tells the app of each part and then the end', async () => {
    const over = play(session(), { solved: 0, firstTime: 0 }, app, tools)
    start()
    await playRight()
    await over
    expect(events).toEqual(['part 1 1', 'part 2 2', 'part 3 3', 'finished 3'])
    expect(said.at(-1)).toBe('All three, first time. The doors are open.')
  })

  it('shows the words that are said', async () => {
    const over = play(session(), { solved: 0, firstTime: 0 }, app, tools)
    start()
    await playRight()
    await over
    expect(shown).toEqual(said)
  })

  it('has told of the third part before the last line, so closing then loses nothing', async () => {
    hold = { words: 'All three' }
    const over = play(session(), { solved: 0, firstTime: 0 }, app, tools)
    start()
    await playRight()
    await heard('All three')
    expect(events).toEqual(['part 1 1', 'part 2 2', 'part 3 3'])
    hold.go!()
    await over
    expect(events.at(-1)).toBe('finished 3')
  })

  it('counts only first answers, and ends with other words', async () => {
    const over = play(session(), { solved: 0, firstTime: 0 }, app, tools)
    start()
    await press('Put <b> in the gap')
    await heard('Try another one')
    await playRight()
    await over
    expect(events).toEqual(['part 1 0', 'part 2 1', 'part 3 2', 'finished 2'])
    expect(said.at(-1)).toBe('The menu is right. The doors are open.')
  })

  it('goes on at the first part that is not done, from its own code', async () => {
    const over = play(session(), { solved: 1, firstTime: 0 }, app, tools)
    start()
    await heard('Ooh, cake')
    expect([...$('#code').children].map((line) => line.textContent)).toContain('Soup<br>')
    expect(said).not.toContain('Now, the food.')
    expect($('#bars').getAttribute('aria-label')).toBe('Part 2 of 3')
    await playRight(1)
    await over
    expect(events).toEqual(['part 2 1', 'part 3 2', 'finished 2'])
  })

  it('that has only its last line left says it, and is finished', async () => {
    const over = play(session(), { solved: 3, firstTime: 1 }, app, tools)
    start()
    await over
    expect(said).toEqual(['The menu is right. The doors are open.'])
    expect(events).toEqual(['finished 1'])
    expect($('#code').textContent).toContain('Cake <s>9</s> 5<br>')
  })

  it('lets another character say a line, and has the next one come in time', async () => {
    void play(session(), { solved: 2, firstTime: 2 }, app, tools)
    start()
    await heard('Be calm')
    const entered = vi.mocked(tools.cast.enter).mock.calls.map(([who]) => who)
    expect(entered[0]).toBe('orb')
    expect(entered.at(-1)).toBe('shard')
    expect(vi.mocked(tools.cast.call).mock.calls.flat()).toContain('shard')
  })
})

describe('the buttons at the top', () => {
  it('pause everything, and go on from there', async () => {
    void play(session(), { solved: 0, firstTime: 0 }, app, tools)
    start()
    await heard('Welcome')
    await press('Pause')
    expect(tools.clock.paused).toBe(true)
    expect($('#paused').hidden).toBe(false)
    $('#paused').click()
    expect(tools.clock.paused).toBe(false)
    expect($('#paused').hidden).toBe(true)
  })

  it('do not pause what has not begun', () => {
    void play(session(), { solved: 0, firstTime: 0 }, app, tools)
    tools.clock.pause()
    expect($('#paused').hidden).toBe(true)
    start()
    expect(tools.clock.paused).toBe(false)
  })

  it('switch the sound and tell the app', async () => {
    void play(session(), { solved: 0, firstTime: 0 }, app, { ...tools, sound: false })
    expect(tools.voice.setSound).toHaveBeenLastCalledWith(false)
    await press('Turn sound on')
    expect(tools.voice.setSound).toHaveBeenLastCalledWith(true)
    expect(tools.effects.setSound).toHaveBeenLastCalledWith(true)
    expect(events).toEqual(['sound true'])
    expect($('#mute').getAttribute('aria-label')).toBe('Turn sound off')
  })

  it('close at any time', async () => {
    void play(session(), { solved: 0, firstTime: 0 }, app, tools)
    await press('Close')
    expect(events).toEqual(['close'])
  })
})

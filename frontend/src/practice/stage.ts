import { CHARACTER_SPECS } from '@/components/tutor/characters'
import type { Cast } from './cast'
import type { Clock } from './clock'
import { paint, writeCode } from './codePanel'
import type { Effects } from './effects'
import { createPageFrame, type PageFrame, rangeOf } from './pageFrame'
import type { Stage } from './questions/stage'
import type { Line, Session, Who } from './script'
import type { Voice } from './voice'

// The screen of a session: everything in practice.html that the script and the questions move.

export interface Tools {
  clock: Clock
  voice: Voice
  effects: Effects
  cast: Cast
  /** False when the app's sound is off. */
  sound?: boolean
  /** The learner has asked for less motion. */
  still?: boolean
}

export interface Screen extends Stage {
  /** Settled once the photos that the code shows are there, or after a while without them. */
  photos(): Promise<void>
  /** Who says the lines that name nobody. */
  speaker: Who
  /** Types the line, and the page follows each letter. */
  typeLive(code: readonly string[], line: number): Promise<void>
  light(to: 'down' | 'up'): Promise<void>
  /**
   * Gives the character all the height that this part leaves free, whichever of these codes is
   * shown; so one size holds for the whole part. Leaves the last code standing.
   */
  makeRoom(codes: readonly (readonly string[])[], look?: { panel?: 'pick' | 'sort'; wanted?: readonly string[] }): void
}

const LETTER_MS = 50
const LINK_MS = 1700
const SWAY_MS = 900
const DIM_MS = 500
const PHOTOS_MS = 3000
/** The character's height, in pixels: no less, and no more than this or half the screen's width. */
const SMALLEST = 98
const TALLEST = 230
/** Between the page and the character. */
const GAP = 10
const SVG = 'http://www.w3.org/2000/svg'
const NAMES: Record<Who, string> = {
  alto: CHARACTER_SPECS.robot.name,
  orb: CHARACTER_SPECS.orb.name,
  shard: CHARACTER_SPECS.shard.name,
  joe: CHARACTER_SPECS.joe.name,
}

/** The words with their bright ones marked. Text only, never HTML. */
function bright(say: string): (string | HTMLElement)[] {
  return say.split('*').map((words, index) => {
    if (index % 2 === 0) return words
    const marked = document.createElement('em')
    marked.textContent = words
    return marked
  })
}

export function createScreen(
  session: Session,
  { clock, voice, effects, cast, still = false }: Tools,
  hooks: { entered(who: Who): void; solved(firstTime: boolean): void },
): Screen {
  const find = <T extends Element>(selector: string): T => document.querySelector<T>(selector)!
  const app = find<HTMLElement>('#app')
  const code = find<HTMLElement>('#code')
  const words = find<HTMLElement>('#say')
  const air = find<HTMLElement>('#air')
  const wanted = find<HTMLElement>('#wanted')
  const frameIn = (host: HTMLElement): PageFrame => createPageFrame(host, session.look.page, session.pictures)
  const page = frameIn(find('#own .page'))
  // Made with the cover still up: until a frame has loaded, nobody knows how high its page is.
  const wish = session.parts.some(({ kind }) => kind === 'match') ? frameIn(wanted.querySelector<HTMLElement>('.page')!) : undefined

  let onStage: Who | null = null
  let coming = Promise.resolve()
  let spoken = 0
  /** How the last answer was, for the colour of the next line's bright words. */
  let tone = ''

  const moving = new Set<Animation>()
  clock.watch((paused) => {
    app.classList.toggle('paused', paused)
    for (const animation of moving) {
      if (paused) animation.pause()
      else animation.play()
    }
  })
  /** Settles when it is over; a hurry ends it. Without motion it is over at once. */
  const animate = async (elements: readonly Element[], frames: (element: Element) => Keyframe[], ms: number, easing: string): Promise<void> => {
    if (still) return
    const made = elements.flatMap((element) => element.animate?.(frames(element), { duration: ms, easing, fill: 'both' }) ?? [])
    for (const animation of made) {
      moving.add(animation)
      if (clock.paused) animation.pause()
    }
    await clock.wait(ms)
    for (const animation of made) {
      moving.delete(animation)
      animation.cancel()
    }
  }

  /** A long line makes the code smaller, so that it is never cut off. */
  const measure = (lines: readonly string[]): void =>
    code.style.setProperty('--letters', String(Math.max(1, ...lines.map((line) => line.length))))
  /** Large text, or a long line, gets smaller where it would cover the page. */
  const fitWords = (): void => {
    const dock = find<HTMLElement>('#dock')
    const boards = [...document.querySelectorAll('.hung:not([hidden]) .board')]
    const covered = (): boolean => boards.some((board) => board.getBoundingClientRect().bottom > dock.getBoundingClientRect().top)
    for (let share = 1; share > 0.6; share -= 0.05) {
      words.style.setProperty('--share', String(share))
      if (!covered()) return
    }
    words.style.setProperty('--share', '1') // It is not the words that are in the way.
  }

  /** How far down the page comes in this part. */
  let lowest = 0
  const reach = (): void => {
    for (const board of document.querySelectorAll('.hung:not([hidden]) .board')) {
      lowest = Math.max(lowest, board.getBoundingClientRect().bottom)
    }
  }
  const size = (): void => {
    const dock = find<HTMLElement>('#dock')
    const tray = find<HTMLElement>('#tray')
    const answers = tray.offsetHeight && tray.offsetHeight + parseFloat(getComputedStyle(tray).marginTop)
    const below = parseFloat(getComputedStyle(app).paddingBottom) + parseFloat(getComputedStyle(dock).paddingBottom)
    const free = app.getBoundingClientRect().bottom - below - answers - GAP - lowest
    const tall = Math.max(SMALLEST, Math.min(TALLEST, app.clientWidth / 2, free))
    app.style.setProperty('--tall', `${Math.round(tall)}px`)
  }
  // Safari's bars come and go, and a phone is turned.
  window.addEventListener('resize', () => {
    reach()
    size()
  })

  const typed = async (line: number, text: string, each: (text: string) => void): Promise<void> => {
    while (code.children.length <= line) {
      const empty = document.createElement('div')
      empty.className = 'ln'
      code.append(empty)
    }
    const row = code.children[line]
    measure([...code.children].map((other, index) => (index === line ? text : (other.textContent ?? ''))))
    row.classList.add('typing')
    cast.look(0.5, -0.7)
    for (let length = 1; length <= text.length; length++) {
      row.replaceChildren(paint(text.slice(0, length)))
      each(text.slice(0, length))
      if (length % 3 === 1) effects.play('tick')
      if (await clock.wait(LETTER_MS)) break
    }
    row.replaceChildren(paint(text))
    each(text)
    row.classList.remove('typing')
    cast.look(0, 0)
  }

  /** The line of light, in the app's own coordinates: from under `from` round to the right of `to`. */
  const beam = (from: DOMRect, to: DOMRect): SVGGElement => {
    const origin = app.getBoundingClientRect()
    const [x1, y1] = [from.left - origin.left + from.width / 2, from.bottom - origin.top]
    const [x2, y2] = [to.right - origin.left + 7, to.top - origin.top + to.height / 2]
    const bend = Math.min(origin.width - 14, Math.max(x1, x2) + 70)
    const group = document.createElementNS(SVG, 'g')
    const path = document.createElementNS(SVG, 'path')
    path.setAttribute('d', `M${x1} ${y1}C${x1} ${y1 + 40} ${bend} ${y1 + 10} ${bend} ${(y1 + y2) / 2}S${x2 + 40} ${y2} ${x2} ${y2}`)
    path.setAttribute('pathLength', '1')
    const ring = document.createElementNS(SVG, 'rect')
    const box = { x: to.left - origin.left - 6, y: to.top - origin.top - 1, width: to.width + 12, height: to.height + 2, rx: 7 }
    for (const [name, value] of Object.entries(box)) ring.setAttribute(name, String(value))
    group.append(path, ring)
    return group
  }

  const screen: Screen = {
    speaker: session.parts[0].who,
    code,
    tray: find('#tray'),
    write(lines, fresh) {
      code.className = ''
      measure(lines)
      writeCode(code, lines, fresh)
    },
    type: (line, text) => typed(line, text, () => {}),
    typeLive: (lines, line) =>
      typed(line, lines[line], (text) => page.show(lines.map((whole, index) => (index === line ? text : whole)))),
    run: (lines) => page.show(lines),
    mini(host, lines) {
      frameIn(host).show(lines)
    },
    want(lines) {
      wanted.hidden = !lines
      wanted.parentElement!.classList.toggle('two', !!lines)
      if (!lines) return
      wish?.show(lines)
    },
    async photos() {
      const script = JSON.stringify(session.parts)
      const names = Object.keys(session.pictures).filter((name) => script.includes(name))
      if (!names.length) return
      await Promise.race([page.fetched(names), new Promise((resolve) => setTimeout(resolve, PHOTOS_MS))])
    },
    makeRoom(codes, { panel, wanted: beside } = {}) {
      lowest = 0
      const measure = (lines: readonly string[]): void => {
        page.show(lines)
        reach()
      }
      for (const lines of codes) {
        screen.write(lines)
        measure(lines)
        if (!panel) continue
        // And once more as it stands while the question is asked.
        code.classList.add(panel)
        if (beside) screen.want(beside)
        measure(lines)
        if (beside) screen.want(null)
      }
      size()
    },
    async say(line: Line) {
      const mine = ++spoken
      const who = line.who ?? screen.speaker
      if (who !== onStage) {
        onStage = who
        coming = coming.then(() => cast.enter(who))
        hooks.entered(who)
      }
      await coming
      // Another line began while this one's character was still on the way.
      if (mine !== spoken) return
      find('#who').textContent = NAMES[who]
      words.className = tone
      tone = ''
      words.replaceChildren(...bright(line.say))
      fitWords()
      if (!still) {
        words.animate?.([{ opacity: 0, transform: 'translateY(8px)' }, { opacity: 1, transform: 'none' }], { duration: 220, easing: 'ease-out' })
      }
      cast.act(line)
      air.classList.toggle('on', who === 'shard')
      await voice.say(line)
      if (mine === spoken) air.classList.remove('on')
    },
    async link(from) {
      const source = 'from' in from ? from.from : code.children[from.link]
      const piece = 'from' in from ? undefined : from.piece
      const start = (piece ? rangeOf(source as HTMLElement, piece) : null) ?? source
      const to = page.boxOf(from.to)
      if (!start || !to) return
      const group = beam(start.getBoundingClientRect(), to)
      find('#light').append(group)
      await clock.wait(LINK_MS)
      group.remove()
    },
    async draw(selector, ms, away = false) {
      const strokes = page.strokes(selector).filter((stroke) => getComputedStyle(stroke).backgroundImage !== 'none')
      const frames = (stroke: Element): Keyframe[] => {
        const full = getComputedStyle(stroke).backgroundSize
        const none = full.replace(/(^|,\s*)\S+/g, '$10%')
        return (away ? [full, none] : [none, full]).map((backgroundSize) => ({ backgroundSize }))
      }
      await animate(strokes, frames, ms, away ? 'ease-in-out' : 'linear')
    },
    sway() {
      const turns = [0, 1.6, -1, 0.5, 0].map((angle) => ({ transform: `rotate(${angle}deg)` }))
      void animate([find('#own .board')], () => turns, SWAY_MS, 'ease-in-out')
    },
    async light(to) {
      app.classList.toggle('dark', to === 'down')
      if (to === 'up') effects.play('wrong')
      else await clock.wait(DIM_MS)
    },
    effect(name) {
      // A guess that was wrong is no mistake.
      if (name === 'right') tone = 'ok'
      if (name === 'wrong') tone = screen.speaker === 'orb' ? '' : 'no'
      effects.play(name)
    },
    wait: (ms) => clock.wait(ms),
    solved: hooks.solved,
  }
  return screen
}

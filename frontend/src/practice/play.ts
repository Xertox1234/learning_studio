import { ask as askCall } from './questions/call'
import { ask as askFind } from './questions/find'
import { ask as askMatch } from './questions/match'
import { ask as askPut } from './questions/put'
import { codeAfter, codeWith, type Effect, linesOf, type Look, type Part, type Session, type Step, type Who } from './script'
import { createScreen, type Screen, type Tools } from './stage'

export type { Tools } from './stage'

/** What the app is told. */
export interface AppLink {
  /** So many parts are done now, and so many of them at the first try. */
  part(solved: number, firstTime: number): void
  finished(firstTime: number): void
  close(): void
  sound(on: boolean): void
}

/** How long a story's strokes take; a question has its own time. */
const DRAW_MS = 1500
/** The next character is loaded once the one before is well on the way. */
const CALL_AFTER_MS = 1500

/** The code as the question leaves it. */
function answered(part: Part): string[] {
  switch (part.kind) {
    case 'put': {
      const [line, at] = part.at
      const code = codeAfter(part.start, part.before)
      code[line] = code[line].slice(0, at) + part.pieces[part.right].code + code[line].slice(at)
      return code
    }
    case 'call':
      return part.run
    case 'find':
      return part.fixed
    case 'match':
      return part.wanted
  }
}

/** Every code a part can show. */
function codesOf(part: Part): string[][] {
  const steps = (code: string[], all: readonly Step[]): string[][] =>
    all.flatMap(({ does = [] }) => does).reduce((codes, effect) => [...codes, codeWith(codes.at(-1)!, effect)], [code])
  const before = steps([...part.start], part.before)
  const asked = before.at(-1)!
  const tried = (): string[][] => {
    switch (part.kind) {
      case 'put':
        return part.pieces.map(({ code: piece }) => {
          const [line, at] = part.at
          return asked.map((text, index) => (index === line ? text.slice(0, at) + piece + text.slice(at) : text))
        })
      case 'call':
        return part.pages.flatMap(({ made }) => (made ? [made.by] : []))
      case 'find':
      case 'match':
        return []
    }
  }
  return [...before, ...tried(), ...steps([...answered(part)], part.after)]
}

/** Who speaks, in order, without the lines only some learners hear. */
function speakers(parts: readonly Part[]): Who[] {
  const all = parts.flatMap((part) => {
    const said = (steps: readonly Step[]): Who[] => steps.flatMap((step) => (step.line ? [step.line.who ?? part.who] : []))
    return [...said(part.before), part.who, ...said(part.after)]
  })
  return all.filter((who, index) => who !== all[index - 1])
}

function dress(app: HTMLElement, look: Look, pictures: Readonly<Record<string, string>>): void {
  const set = (name: string, value: string): void => app.style.setProperty(name, value)
  look.sky.forEach((colour, index) => set(`--sky-${index + 1}`, colour))
  look.sill.forEach((colour, index) => set(`--sill-${index + 1}`, colour))
  set('--glow', look.shape.glow)
  app.dataset.frame = look.frame
  const shape = app.querySelector<HTMLElement>('#shape')!
  if ('picture' in look.shape) {
    shape.className = 'picture'
    shape.style.backgroundImage = `url(${JSON.stringify(pictures[look.shape.picture])})`
    return
  }
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
  svg.setAttribute('viewBox', '0 0 100 100')
  const path = document.createElementNS('http://www.w3.org/2000/svg', 'path')
  path.setAttribute('d', look.shape.path)
  path.setAttribute('fill', look.shape.fill)
  svg.append(path)
  shape.replaceChildren(svg)
}

/** Plays a session from where the learner left it. Settles when its last line has been said. */
export async function play(
  session: Session,
  from: { solved: number; firstTime: number },
  link: AppLink,
  tools: Tools,
): Promise<void> {
  const { clock, voice, effects, cast } = tools
  const { parts } = session
  const find = <T extends HTMLElement>(selector: string): T => document.querySelector<T>(selector)!
  const app = find('#app')
  let { solved, firstTime } = from
  let begun = false

  const order = speakers(parts.slice(solved))
  let turn = 0
  const last = parts[parts.length - 1]
  const screen: Screen = createScreen(session, tools, {
    entered(who) {
      const at = order.indexOf(who, turn)
      if (at >= 0) turn = at
      const next = order[turn + 1]
      if (next) void clock.wait(CALL_AFTER_MS).then(() => cast.call(next))
    },
    solved(first) {
      solved += 1
      if (first) firstTime += 1
      progress()
      link.part(solved, firstTime)
    },
  })

  dress(app, session.look, session.pictures)
  const bars = find('#bars')
  bars.replaceChildren(...parts.map(() => document.createElement('i')))
  const progress = (): void => {
    ;[...bars.children].forEach((bar, index) => (bar.className = index < solved ? 'done' : index === solved ? 'now' : ''))
    bars.setAttribute('aria-label', solved < parts.length ? `Part ${solved + 1} of ${parts.length}` : `All ${parts.length} parts done`)
    app.style.setProperty('--rise', String(solved))
  }
  progress()

  // The buttons at the top.
  find('#close').onclick = () => link.close()
  let sound = tools.sound ?? true
  const mute = find('#mute')
  const showSound = (): void => {
    voice.setSound(sound)
    effects.setSound(sound)
    mute.classList.toggle('silent', !sound)
    mute.setAttribute('aria-label', sound ? 'Turn sound off' : 'Turn sound on')
  }
  showSound()
  mute.onclick = () => {
    sound = !sound
    showSound()
    link.sound(sound)
  }
  const curtain = find('#paused')
  clock.watch((paused) => (curtain.hidden = !(paused && begun)))
  find('#pause').onclick = () => begun && clock.pause()
  curtain.onclick = () => clock.resume()
  app.onclick = (event) => {
    if (begun && !(event.target as Element).closest('button')) clock.hurry()
  }

  // The cover, over the page as it will be.
  const end = [...codeAfter(answered(last), last.after)]
  screen.write(end)
  screen.run(end)
  const prepare = (index: number): void =>
    voice.prepare([
      ...parts.slice(index, index + 2).flatMap(linesOf),
      ...(index + 2 >= parts.length ? [session.end.all, session.end.some] : []),
    ])
  prepare(solved)
  void cast.call(order[0] ?? session.end.some.who ?? last.who)
  const photos = screen.photos()
  const cover = find('#cover')
  cover.querySelector('h1')!.textContent = session.title
  cover.querySelector('p')!.textContent = session.intro
  await new Promise<void>((resolve) => {
    find('#start').onclick = () => {
      voice.unlock()
      void effects.unlock()
      cover.hidden = true
      begun = true
      clock.resume()
      resolve()
    }
  })

  // A part is measured before it is played, and a photo has no height until it is there.
  await photos

  /** The code now, as the script has changed it. */
  let code: string[] = []
  const happen = async (effect: Effect, aside: Promise<void>[]): Promise<void> => {
    if ('link' in effect) return screen.link(effect)
    if ('draw' in effect) return void aside.push(screen.draw(effect.draw, DRAW_MS))
    if ('sway' in effect) return screen.sway()
    if ('light' in effect) return screen.light(effect.light)
    code = codeWith(code, effect)
    if ('type' in effect) return screen.typeLive(code, effect.type)
    screen.write(code)
    screen.run(code)
  }
  const perform = async (steps: readonly Step[]): Promise<void> => {
    for (const { line, does = [] } of steps) {
      const aside: Promise<void>[] = []
      const effectsInTurn = async (): Promise<void> => {
        for (const effect of does) await happen(effect, aside)
        await Promise.all(aside)
      }
      await Promise.all([line && screen.say(line), effectsInTurn()])
    }
  }
  const question = (part: Part): Promise<void> => {
    switch (part.kind) {
      case 'put':
        return askPut(part, screen)
      case 'call':
        return askCall(part, screen)
      case 'find':
        return askFind(part, screen)
      case 'match':
        return askMatch(part, screen)
    }
  }

  for (let index = solved; index < parts.length; index++) {
    const part = parts[index]
    app.dataset.kind = part.kind
    screen.speaker = part.who
    prepare(index)
    screen.makeRoom(codesOf(part), {
      panel: part.kind === 'find' ? 'pick' : part.kind === 'match' ? 'sort' : undefined,
      wanted: part.kind === 'match' ? part.wanted : undefined,
    })
    code = [...part.start]
    screen.write(code)
    screen.run(code)
    await perform(part.before)
    await question(part)
    code = [...answered(part)]
    screen.write(code)
    await perform(part.after)
  }

  app.dataset.kind = 'end'
  screen.makeRoom([end])
  screen.speaker = last.who
  effects.play('done')
  await screen.say(firstTime === parts.length ? session.end.all : session.end.some)
  link.finished(firstTime)
}

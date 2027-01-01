import { paint, writeCode } from '../codePanel'
import { codeAfter, type MatchPart } from '../script'
import { draggable } from './drag'
import { button, type Stage } from './stage'

/** Joe's question: put the lines in order until the two pages are the same. */

export async function ask(part: MatchPart, stage: Stage): Promise<void> {
  const code = codeAfter(part.start, part.before)
  let busy = false
  let held: number | null = null

  const lines = (): HTMLElement[] => [...stage.code.querySelectorAll<HTMLElement>('button')]
  const hold = (index: number | null): void => {
    held = index
    lines().forEach((line, number) => line.setAttribute('aria-pressed', String(number === index)))
  }
  const swap = (one: number, other: number): void => {
    ;[code[one], code[other]] = [code[other], code[one]]
    draw()
    lines()[other].focus({ preventScroll: true })
    stage.effect('place')
    stage.run(code)
  }
  const draw = (): void => {
    held = null
    stage.code.replaceChildren(...code.map(lineButton))
  }
  const lineButton = (text: string, index: number): HTMLElement => {
    const line = button('ln', `Line ${index + 1}: ${text}`)
    line.append(paint(text))
    line.setAttribute('aria-pressed', 'false')
    const home = (): void => {
      line.classList.remove('held')
      line.style.transform = ''
    }
    let moved = 0
    draggable(line, {
      allowed: () => !busy,
      moved(_x, y) {
        moved = y
        line.classList.add('held')
        line.style.transform = `translateY(${y}px)`
      },
      dropped() {
        home()
        if (busy) return
        const box = line.getBoundingClientRect()
        const at = box.top + box.height / 2 + moved
        const onto = lines().findIndex((other) => {
          const { top, bottom } = other.getBoundingClientRect()
          return top <= at && at < bottom
        })
        if (onto >= 0 && onto !== index) swap(index, onto)
      },
      broken: home,
      tapped() {
        if (held === null) hold(index)
        else if (held === index) hold(null)
        else swap(held, index)
      },
    })
    return line
  }

  stage.write(code)
  // First, because the page beside it makes the learner's own narrower.
  stage.want(part.wanted)
  stage.run(code)
  draw()
  stage.code.classList.add('sort')
  const check = button('go', 'Check', 'Check')
  stage.tray.replaceChildren(check)

  void stage.say(part.ask)
  for (let tries = 1; ; tries++) {
    await new Promise<void>((resolve) => (check.onclick = () => !busy && resolve()))
    busy = true
    hold(null)
    const wrong = code.findIndex((text, index) => text !== part.wanted[index])
    if (wrong < 0) {
      stage.effect('right')
      stage.tray.replaceChildren()
      stage.code.classList.remove('sort')
      writeCode(stage.code, code)
      stage.solved(tries === 1)
      await stage.say(part.right)
      stage.want(null)
      return
    }
    stage.effect('wrong')
    const line = lines()[wrong]
    line.classList.add('astray')
    await stage.say(part.misplaced[wrong])
    line.classList.remove('astray')
    busy = false
  }
}

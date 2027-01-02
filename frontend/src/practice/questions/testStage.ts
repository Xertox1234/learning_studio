import { writeCode } from '../codePanel'
import type { Line } from '../script'
import type { Stage } from './stage'

/** A line that is only its words. */
export const said = (say: string): Line => ({ say, audio: '', duration: 1, mouth: [] })

/**
 * A stand-in for the screen that keeps a list of what happened. What takes time takes none, unless
 * the test holds it: then a line is over when `release` is called.
 */
export function testStage(): Stage & { log: string[]; hold(): void; release(): void } {
  const log: string[] = []
  const code = document.createElement('div')
  const tray = document.createElement('div')
  document.body.replaceChildren(code, tray)
  let held: Promise<void> | undefined
  let release = (): void => {}
  const over = async (): Promise<void> => held
  return {
    log,
    hold() {
      held = new Promise((resolve) => (release = resolve))
    },
    release() {
      held = undefined
      release()
    },
    code,
    tray,
    write(lines, fresh) {
      writeCode(code, lines, fresh)
      log.push(`write ${lines.join('|')}${fresh ? ` *${fresh[1]}` : ''}`)
    },
    type: async (line, text) => void log.push(`type ${line} ${text}`),
    run: (lines) => void log.push(`run ${lines.join('|')}`),
    mini(host, lines) {
      host.dataset.code = lines.join('|')
    },
    want: (lines) => void log.push(`want ${lines ? lines.join('|') : 'nothing'}`),
    say(line) {
      log.push(`say ${line.say}`)
      return over()
    },
    link(from) {
      log.push('from' in from ? `link ${from.from.textContent} > ${from.to}` : `link ${from.piece} > ${from.to}`)
      return over()
    },
    draw: async (selector, _ms, away) => void log.push(`${away ? 'wipe' : 'draw'} ${selector}`),
    sway: () => {},
    effect: (name) => void log.push(name),
    wait: async () => false,
    solved: (firstTime) => void log.push(`solved ${firstTime}`),
  }
}

/** Lets everything that waits for nothing happen. */
export const settle = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 0))

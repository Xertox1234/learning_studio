import type { EffectName } from '../effects'
import type { Fresh, LinkEffect, Line } from '../script'

/** What a question can do with the screen. The real one is made in ../stage.ts. */
export interface Stage {
  /** The code panel: one child for each line. */
  readonly code: HTMLElement
  /** Where the answers stand, under the character. */
  readonly tray: HTMLElement
  /** Writes the code in the panel, with its new piece lit. The page stays as it is. */
  write(code: readonly string[], fresh?: Fresh): void
  /** Types this line in the panel. The page stays as it is. */
  type(line: number, text: string): Promise<void>
  /** Shows the page this code makes. The panel stays as it is. */
  run(code: readonly string[]): void
  /** Puts a small page in here, as this code makes it. */
  mini(host: HTMLElement, code: readonly string[]): void
  /** Stands the page that is wanted beside the learner's own, or takes it away. */
  want(code: readonly string[] | null): void
  /** Settles when the line has been said. */
  say(line: Line): Promise<void>
  /** Light from a piece of the code, or from an element, to words on the page. */
  link(from: LinkEffect | { from: HTMLElement; to: string }): Promise<void>
  /** Draws the strokes on the page, or wipes them away. */
  draw(selector: string, ms: number, away?: boolean): Promise<void>
  sway(): void
  effect(name: EffectName): void
  wait(ms: number): Promise<boolean>
  /** The answer is right: the part is done, whatever is still said about it. */
  solved(firstTime: boolean): void
}

/** Settles with the number of the button that is pressed. */
export function choose(buttons: readonly HTMLElement[]): Promise<number> {
  return new Promise((resolve) => {
    buttons.forEach((button, index) => {
      button.onclick = () => {
        for (const other of buttons) other.onclick = null
        resolve(index)
      }
    })
  })
}

export function button(className: string, label: string, text = ''): HTMLButtonElement {
  const made = document.createElement('button')
  made.type = 'button'
  made.className = className
  made.textContent = text
  made.setAttribute('aria-label', label)
  return made
}

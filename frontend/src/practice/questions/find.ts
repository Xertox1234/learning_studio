import { tagsOf } from '../codePanel'
import { codeAfter, type FindPart } from '../script'
import { button, choose, type Stage } from './stage'

/** Shard's question: which tag did this? */

const WIPE_MS = 900

export async function ask(part: FindPart, stage: Stage): Promise<void> {
  const code = codeAfter(part.start, part.before)
  const tags: { button: HTMLButtonElement; line: number; index: number }[] = []
  stage.write(code)
  code.forEach((text, line) => {
    let index = 0
    const pieces = text.split(/(<[^>]*>)/).map((piece) => {
      if (!piece.startsWith('<')) return piece
      const tag = button('t', `${piece}, line ${line + 1}`, piece)
      tags.push({ button: tag, line, index: index++ })
      return tag
    })
    stage.code.children[line].replaceChildren(...pieces)
  })
  stage.code.classList.add('pick')

  void stage.say(part.ask)
  for (let tries = 1; ; tries++) {
    const picked = tags[await choose(tags.map((tag) => tag.button))]
    const is = ([line, index]: readonly (number | string)[]): boolean => line === picked.line && index === picked.index
    if (is(part.right)) {
      for (const tag of tags) tag.button.classList.remove('fine')
      picked.button.classList.add('found')
      stage.effect('right')
      stage.solved(tries === 1)
      break
    }
    picked.button.classList.add('fine')
    picked.button.setAttribute('aria-label', `${picked.button.textContent}, line ${picked.line + 1}, not this one`)
    stage.effect('wrong')
    const wrong = part.wrong.find(({ at }) => at.some(is))!
    const [, , to] = wrong.at.find(is)!
    await Promise.all([stage.say(wrong.reply), stage.link({ from: picked.button, to })])
  }
  await stage.say(part.found)
  await stage.draw('s', WIPE_MS, true)
  stage.effect('place')
  const [line, index] = part.right
  const mended = tagsOf(part.fixed[line])[index]
  stage.code.classList.remove('pick')
  stage.write(part.fixed, mended ? [line, mended] : undefined)
  stage.run(part.fixed)
  stage.sway()
}

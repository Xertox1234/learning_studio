import type { CallPart } from '../script'
import { button, choose, type Stage } from './stage'

/** Orb's question: which page will this new code make? Then it runs. */

const DRAW_MS = 600

export async function ask(part: CallPart, stage: Stage): Promise<void> {
  const [line] = part.fresh
  stage.write(part.run.map((text, index) => (index === line ? '' : text)))
  await stage.type(line, part.run[line])
  stage.write(part.run, part.fresh)

  const pages = part.pages.map((page) => {
    const pick = button('mini', page.label)
    const host = document.createElement('span')
    host.className = 'mini-page'
    pick.append(host)
    return pick
  })
  stage.tray.replaceChildren(...pages)
  part.pages.forEach((page, index) => stage.mini(pages[index].firstElementChild as HTMLElement, [page.code]))

  void stage.say(part.ask)
  const index = await choose(pages)
  const { made } = part.pages[index]
  pages[index].classList.add('picked')
  stage.effect('tick')
  await stage.say(part.go)

  stage.run(part.run)
  stage.sway()
  await stage.draw('s', DRAW_MS)
  const right = index === part.right
  if (!right) pages[index].classList.add('no')
  pages[part.right].classList.add('yes')
  stage.effect(right ? 'right' : 'wrong')
  stage.solved(right)
  const light = (piece: string) => stage.link({ link: line, piece, to: part.to })
  await Promise.all([stage.say(right ? part.knew : part.found), light(part.fresh[1])])
  if (made) {
    // The page they thought of has code of its own.
    stage.write(made.by, made.fresh)
    stage.run(made.by)
    stage.sway()
    await Promise.all([stage.say(made.reply), stage.link({ link: made.fresh[0], piece: made.fresh[1], to: part.to })])
    stage.write(part.run)
    stage.run(part.run)
  }
  stage.tray.replaceChildren()
}

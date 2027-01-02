import { paint } from '../codePanel'
import { codeAfter, type PutPart } from '../script'
import { draggable } from './drag'
import { button, type Stage } from './stage'

/** Alto's question: which piece belongs in the gap? Every piece really runs. */

/** How near the middle of the gap a piece has to be let go. */
const NEAR = 78
/** A dragged piece stays clear of the finger. */
const ABOVE_FINGER = 34
const GLIDE_MS = 160

const middle = (element: HTMLElement): { x: number; y: number } => {
  const box = element.getBoundingClientRect()
  return { x: box.left + box.width / 2, y: box.top + box.height / 2 }
}

export async function ask(part: PutPart, stage: Stage): Promise<void> {
  const code = codeAfter(part.start, part.before)
  const [line, at] = part.at
  const [left, right] = [code[line].slice(0, at), code[line].slice(at)]
  const withPiece = (piece: string): string[] => code.map((text, index) => (index === line ? left + piece + right : text))

  stage.write(code)
  // As small as the longest piece needs, and two letters for the edges of the gap: it must not
  // jump when a piece goes in.
  const longest = part.pieces.flatMap((piece) => withPiece(piece.code)).map((text, index) => text.length + (index % code.length === line ? 2 : 0))
  stage.code.style.setProperty('--letters', String(Math.max(...longest)))
  const slot = document.createElement('span')
  stage.code.children[line].replaceChildren(paint(left), slot, paint(right))
  const empty = (): void => {
    slot.className = 'slot'
    slot.textContent = ''
  }
  empty()

  let take: (index: number) => void = () => {}
  let busy = false
  const tiles = part.pieces.map((piece, index) => {
    const tile = button('tile', `Put ${piece.code} in the gap`, piece.code)
    let [x, y] = [0, 0]
    const move = (toX: number, toY: number, transition = 'none'): void => {
      ;[x, y] = [toX, toY]
      tile.style.transition = transition
      tile.style.transform = x || y ? `translate(${x}px, ${y}px)` : ''
    }
    const away = (): { x: number; y: number } => {
      const [to, now] = [middle(slot), middle(tile)]
      return { x: to.x - now.x, y: to.y - now.y }
    }
    const near = (): boolean => Math.hypot(away().x, away().y) < NEAR
    const home = (): void => {
      tile.classList.remove('held')
      slot.classList.remove('near')
      move(0, 0, 'transform .28s cubic-bezier(.2,.8,.2,1)')
    }
    const place = async (): Promise<void> => {
      busy = true
      tile.classList.add('held')
      const to = away()
      move(x + to.x, y + to.y, `transform ${GLIDE_MS}ms ease-out`)
      await stage.wait(GLIDE_MS)
      stage.effect('place')
      tile.style.visibility = 'hidden'
      home()
      take(index)
    }
    draggable(tile, {
      allowed: () => !busy,
      held: () => tile.classList.add('held'),
      moved(toX, toY) {
        move(toX, toY - ABOVE_FINGER)
        slot.classList.toggle('near', near())
      },
      dropped() {
        // Another finger may have put a piece in since this one was taken up.
        if (busy) return home()
        if (near()) return void place()
        stage.effect('lift')
        home()
      },
      broken: home,
      tapped: () => void place(),
    })
    // A finger that was put down and lifted without moving: the tap follows, or the tile goes back.
    tile.addEventListener('pointerup', () => !busy && !slot.classList.contains('near') && tile.classList.remove('held'))
    return tile
  })
  // Long pieces make all of them smaller, so that the row fits.
  stage.tray.style.setProperty('--pieces', String(tiles.length))
  stage.tray.style.setProperty('--letters', String(part.pieces.reduce((sum, piece) => sum + piece.code.length, 0)))
  stage.tray.replaceChildren(...tiles)

  void stage.say(part.ask)
  for (let tries = 1; ; tries++) {
    const index = await new Promise<number>((resolve) => (take = resolve))
    const piece = part.pieces[index]
    slot.className = 'slot full'
    slot.textContent = piece.code
    stage.run(withPiece(piece.code))
    if (index === part.right) {
      stage.effect('right')
      stage.tray.replaceChildren()
      stage.solved(tries === 1)
      await Promise.all([stage.say(piece.reply), stage.link({ from: slot, to: piece.to })])
      return
    }
    slot.classList.add('no')
    stage.effect('wrong')
    await Promise.all([stage.say(piece.reply), stage.link({ from: slot, to: piece.to })])
    stage.effect('lift')
    empty()
    tiles[index].style.visibility = ''
    stage.run(code)
    busy = false
    void stage.say(part.again)
  }
}

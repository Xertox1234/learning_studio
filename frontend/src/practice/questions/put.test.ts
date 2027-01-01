import { beforeEach, describe, expect, it } from 'vitest'
import type { PutPart } from '../script'
import { ask } from './put'
import { said, settle, testStage } from './testStage'

const part: PutPart = {
  who: 'alto', kind: 'put', start: ['Soup', 'Bread'], before: [], ask: said('ask'), after: [], at: [0, 4], right: 1, again: said('again'),
  pieces: [
    { code: '<b>', to: 'Bread', reply: said('bold') },
    { code: '<br>', to: 'Bread', reply: said('yes') },
    { code: '<small>', to: 'Bread', reply: said('small') },
  ],
}

let stage: ReturnType<typeof testStage>
let done: boolean
const tiles = () => [...stage.tray.querySelectorAll<HTMLElement>('button')]
const slot = () => stage.code.querySelector<HTMLElement>('.slot')!

beforeEach(async () => {
  stage = testStage()
  done = false
  void ask(part, stage).then(() => (done = true))
  await settle()
})

/** Drags this tile by so much; the gap is 200 above the tiles. */
const drag = (tile: HTMLElement, x: number, y: number): void => {
  slot().getBoundingClientRect = () => new DOMRect(0, 0, 40, 40)
  tile.getBoundingClientRect = () => {
    const [dx, dy] = /translate\((-?[\d.]+)px, ?(-?[\d.]+)px\)/.exec(tile.style.transform)?.slice(1).map(Number) ?? [0, 0]
    return new DOMRect(dx, 200 + dy, 40, 40)
  }
  const at = (type: string, clientX: number, clientY: number) =>
    tile.dispatchEvent(new PointerEvent(type, { pointerId: 1, clientX, clientY, bubbles: true }))
  at('pointerdown', 10, 210)
  at('pointermove', 10 + x, 210 + y)
  at('pointerup', 10 + x, 210 + y)
  tile.dispatchEvent(new MouseEvent('click', { detail: 1 })) // a browser sends one after a drag too
}

describe('put it in', () => {
  it('shows the gap in its place and every piece with a name', () => {
    expect(stage.code.children[0].textContent).toBe('Soup')
    expect(slot().previousSibling!.textContent).toBe('Soup')
    expect(tiles().map((tile) => tile.getAttribute('aria-label'))).toEqual([
      'Put <b> in the gap', 'Put <br> in the gap', 'Put <small> in the gap',
    ])
    expect(stage.log).toContain('say ask')
  })

  it('says how much has to fit in the row, so that long pieces get smaller', () => {
    expect(stage.tray.style.getPropertyValue('--pieces')).toBe('3')
    expect(stage.tray.style.getPropertyValue('--letters')).toBe('14')
  })

  it('makes the code small enough for its longest piece from the start', () => {
    // Soup<small>, and two for the edges of the gap
    expect(stage.code.style.getPropertyValue('--letters')).toBe('13')
  })

  it('takes a tap on the right piece', async () => {
    tiles()[1].click()
    await settle()
    expect(done).toBe(true)
    expect(stage.log.slice(-6)).toEqual(['place', 'run Soup<br>|Bread', 'right', 'solved true', 'say yes', 'link <br> > Bread'])
    expect(tiles()).toHaveLength(0)
    expect(stage.code.children[0].textContent).toBe('Soup<br>')
  })

  it('looks wrong in the gap while a wrong piece is explained, and no longer', async () => {
    stage.hold()
    tiles()[0].click()
    await settle()
    expect(slot().classList.contains('no')).toBe(true)
    stage.release()
    await settle()
    expect(slot().classList.contains('no')).toBe(false)
  })

  it('takes a drag to the gap', async () => {
    drag(tiles()[1], 0, -190)
    await settle()
    expect(stage.log).toContain('solved true')
  })

  it('sends a piece home that is dropped elsewhere, and counts it as nothing', async () => {
    const tile = tiles()[0]
    drag(tile, 0, -60)
    await settle()
    expect(stage.log.at(-1)).toBe('lift')
    expect(tile.style.transform).toBe('')
    tiles()[1].click()
    await settle()
    expect(stage.log).toContain('solved true')
  })

  it('runs a wrong piece, explains it, takes it out and asks again', async () => {
    tiles()[0].click()
    await settle()
    expect(stage.log.slice(-7)).toEqual([
      'run Soup<b>|Bread', 'wrong', 'say bold', 'link <b> > Bread', 'lift', 'run Soup|Bread', 'say again',
    ])
    expect(slot().textContent).toBe('')
    expect(tiles().every((tile) => tile.style.visibility === '')).toBe(true)
    tiles()[1].click()
    await settle()
    expect(stage.log).toContain('solved false')
  })

  it('takes no second piece while one is being shown', async () => {
    stage.hold()
    tiles()[0].click()
    await settle()
    const before = stage.log.length
    tiles()[1].click()
    drag(tiles()[1], 0, -190)
    await settle()
    expect(stage.log).toHaveLength(before)
    stage.release()
    await settle()
    expect(stage.log.at(-1)).toBe('say again')
  })

  it('sends a second piece home that is let go while the first is being explained', async () => {
    const [wrong, right] = tiles()
    const finger = (tile: HTMLElement, type: string, y: number) =>
      tile.dispatchEvent(new PointerEvent(type, { pointerId: tile === wrong ? 1 : 2, clientX: 10, clientY: y, bubbles: true }))
    finger(right, 'pointerdown', 10)
    finger(right, 'pointermove', 30)
    stage.hold()
    wrong.click()
    await settle()
    finger(right, 'pointerup', 30) // everything measures nothing here, so this is near the gap
    await settle()
    expect(right.style.visibility).toBe('')
    expect(right.style.transform).toBe('')
    stage.release()
    await settle()
    right.click()
    await settle()
    expect(stage.log).toContain('solved false')
  })
})

import { beforeEach, describe, expect, it } from 'vitest'
import type { MatchPart } from '../script'
import { ask } from './match'
import { said, settle, testStage } from './testStage'

const part: MatchPart = {
  who: 'joe', kind: 'match', start: ['c', '<br>', 'a', '<br>', 'b'], before: [], ask: said('ask'), after: [],
  wanted: ['a', '<br>', 'b', '<br>', 'c'], right: said('right'),
  misplaced: { 0: said('0'), 1: said('1'), 2: said('2'), 3: said('3'), 4: said('4') },
}

let stage: ReturnType<typeof testStage>
const lines = () => [...stage.code.querySelectorAll<HTMLElement>('button')]
const order = () => lines().map((line) => line.textContent).join('|')
const check = () => stage.tray.querySelector<HTMLElement>('button')!
const swap = async (one: number, other: number): Promise<void> => {
  lines()[one].click()
  lines()[other].click()
  await settle()
}

beforeEach(async () => {
  stage = testStage()
  void ask(part, stage)
  await settle()
})

describe('match it', () => {
  it('stands the wanted page beside the one there is', () => {
    expect(stage.log).toEqual(['write c|<br>|a|<br>|b', 'want a|<br>|b|<br>|c', 'run c|<br>|a|<br>|b', 'say ask'])
    expect(lines().map((line) => line.getAttribute('aria-label'))[0]).toBe('Line 1: c')
    expect(check().textContent).toBe('Check')
  })

  it('swaps two lines that are tapped, and shows the page they make', async () => {
    lines()[0].click()
    expect(lines()[0].getAttribute('aria-pressed')).toBe('true')
    lines()[2].click()
    await settle()
    expect(order()).toBe('a|<br>|c|<br>|b')
    expect(stage.log.at(-1)).toBe('run a|<br>|c|<br>|b')
  })

  it('lets go of a line that is tapped twice', async () => {
    await swap(0, 0)
    expect(order()).toBe('c|<br>|a|<br>|b')
    expect(lines()[0].getAttribute('aria-pressed')).toBe('false')
  })

  it('swaps a line with the one it is dropped on', async () => {
    lines().forEach((line, index) => (line.getBoundingClientRect = () => new DOMRect(0, index * 50, 200, 50)))
    const at = (type: string, clientY: number) =>
      lines()[0].dispatchEvent(new PointerEvent(type, { pointerId: 1, clientX: 10, clientY, bubbles: true }))
    at('pointerdown', 25)
    at('pointermove', 120)
    at('pointerup', 120)
    await settle()
    expect(order()).toBe('a|<br>|c|<br>|b')
  })

  it('names the first line out of place, and only then', async () => {
    check().click()
    await settle()
    expect(stage.log.slice(-2)).toEqual(['wrong', 'say 0'])
    await swap(0, 2)
    check().click()
    await settle()
    expect(stage.log.slice(-2)).toEqual(['wrong', 'say 2'])
  })

  it('is right when the lines are, whichever of two equal ones stands where', async () => {
    await swap(1, 3) // the two equal lines
    await swap(0, 2)
    await swap(2, 4)
    check().click()
    await settle()
    expect(stage.log.slice(-4)).toEqual(['right', 'solved true', 'say right', 'want nothing'])
    expect(lines()).toHaveLength(0)
    expect(stage.tray.children).toHaveLength(0)
  })

  it('moves and checks nothing while an answer is being shown', async () => {
    stage.hold()
    check().click()
    await settle()
    const before = stage.log.length
    check().click()
    await swap(0, 2)
    expect(stage.log).toHaveLength(before)
    stage.release()
    await settle()
    await swap(0, 2)
    await swap(2, 4)
    check().click()
    await settle()
    expect(stage.log).toContain('solved false')
  })

  it('moves no line that is let go while an answer is being explained', async () => {
    lines().forEach((line, index) => (line.getBoundingClientRect = () => new DOMRect(0, index * 50, 200, 50)))
    const line = lines()[0]
    const at = (type: string, clientY: number) => line.dispatchEvent(new PointerEvent(type, { pointerId: 1, clientX: 10, clientY, bubbles: true }))
    at('pointerdown', 25)
    at('pointermove', 120)
    stage.hold()
    check().click()
    await settle()
    at('pointerup', 120)
    expect(order()).toBe('c|<br>|a|<br>|b')
    expect(line.style.transform).toBe('')
  })
})

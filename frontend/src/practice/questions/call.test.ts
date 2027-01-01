import { beforeEach, describe, expect, it } from 'vitest'
import type { CallPart } from '../script'
import { ask } from './call'
import { said, settle, testStage } from './testStage'

const part: CallPart = {
  who: 'orb', kind: 'call', start: ['Soup'], before: [], ask: said('ask'), after: [], right: 1, to: '9',
  run: ['<s>9</s>', 'Soup'], fresh: [0, '<s>9</s>'], go: said('go'), knew: said('knew'), found: said('found'),
  pages: [
    { code: '<small>9</small>', label: 'Smaller', made: { by: ['<small>9</small>', 'Soup'], fresh: [0, '<small>9</small>'], reply: said('small') } },
    { code: '<s>9</s>', label: 'Crossed out' },
    { code: '<b>9</b>', label: 'Bolder', made: { by: ['<b>9</b>', 'Soup'], fresh: [0, '<b>9</b>'], reply: said('bold') } },
  ],
}

let stage: ReturnType<typeof testStage>
const pages = () => [...stage.tray.querySelectorAll<HTMLElement>('button')]

beforeEach(async () => {
  stage = testStage()
  void ask(part, stage)
  await settle()
})

describe('call it', () => {
  it('shows the new code before it has run, and three pages to pick from', () => {
    expect(stage.log).toEqual(['write |Soup', 'type 0 <s>9</s>', 'write <s>9</s>|Soup *<s>9</s>', 'say ask'])
    expect(pages().map((page) => page.getAttribute('aria-label'))).toEqual(['Smaller', 'Crossed out', 'Bolder'])
    expect(pages().map((page) => page.querySelector<HTMLElement>('[data-code]')!.dataset.code)).toEqual([
      '<small>9</small>', '<s>9</s>', '<b>9</b>',
    ])
  })

  it('runs the code after the right pick and explains no other', async () => {
    stage.log.length = 0
    pages()[1].click()
    await settle()
    expect(stage.log).toEqual([
      'tick', 'say go', 'run <s>9</s>|Soup', 'draw s', 'right', 'solved true', 'say knew', 'link <s>9</s> > 9',
    ])
    expect(pages()).toHaveLength(0)
  })

  it('shows what would have made the page after a wrong pick, then goes back', async () => {
    stage.log.length = 0
    pages()[2].click()
    await settle()
    expect(stage.log).toEqual([
      'tick', 'say go', 'run <s>9</s>|Soup', 'draw s', 'wrong', 'solved false', 'say found', 'link <s>9</s> > 9',
      'write <b>9</b>|Soup *<b>9</b>', 'run <b>9</b>|Soup', 'say bold', 'link <b>9</b> > 9',
      'write <s>9</s>|Soup', 'run <s>9</s>|Soup',
    ])
  })

  it('marks the wrong page that was picked and the right one, once the code has run', async () => {
    const marks = () => pages().map((page) => ['no', 'yes'].filter((mark) => page.classList.contains(mark)).join())
    const all = pages()
    all[2].click()
    expect(marks()).toEqual(['', '', ''])
    await settle()
    expect(all.map((page) => page.className.replace('mini', '').replace('picked', '').trim())).toEqual(['', 'yes', 'no'])
  })

  it('takes one pick', async () => {
    stage.hold()
    pages()[0].click()
    pages()[1].click()
    await settle()
    stage.release()
    await settle()
    expect(stage.log.filter((entry) => entry.startsWith('solved'))).toEqual(['solved false'])
  })
})

import { beforeEach, describe, expect, it } from 'vitest'
import type { FindPart } from '../script'
import { ask } from './find'
import { said, settle, testStage } from './testStage'

const part: FindPart = {
  who: 'shard', kind: 'find', start: ['<h1>Hi</h1>', 'Cake <s>9<s> 5<br>', 'Tea'], before: [], ask: said('ask'), after: [],
  right: [1, 1], found: said('found'), fixed: ['<h1>Hi</h1>', 'Cake <s>9</s> 5<br>', 'Tea'],
  wrong: [
    { at: [[0, 0, 'Hi'], [0, 1, 'Hi']], reply: said('title') },
    { at: [[1, 0, '9']], reply: said('starts') },
    { at: [[1, 2, 'Tea']], reply: said('new line') },
  ],
}

let stage: ReturnType<typeof testStage>
const tags = () => [...stage.code.querySelectorAll<HTMLElement>('button')]

beforeEach(async () => {
  stage = testStage()
  void ask(part, stage)
  await settle()
})

describe('find it', () => {
  it('makes a button of every tag and of nothing else', () => {
    expect(tags().map((tag) => tag.getAttribute('aria-label'))).toEqual([
      '<h1>, line 1', '</h1>, line 1', '<s>, line 2', '<s>, line 2', '<br>, line 2',
    ])
    expect(stage.code.children[1].textContent).toBe('Cake <s>9<s> 5<br>')
  })

  it('explains a wrong tag by what it does, marks it, and goes on asking', async () => {
    tags()[2].click()
    await settle()
    expect(stage.log.slice(-3)).toEqual(['wrong', 'say starts', 'link <s> > 9'])
    expect(tags()[2].classList.contains('no')).toBe(true)
    expect(tags()[2].getAttribute('aria-label')).toBe('<s>, line 2, not this one')
    tags()[4].click()
    await settle()
    expect(stage.log.slice(-2)).toEqual(['say new line', 'link <br> > Tea'])
  })

  it('ends at the right one, says so, and puts it right', async () => {
    tags()[3].click()
    await settle()
    expect(stage.log.slice(-7)).toEqual([
      'right', 'solved true', 'say found', 'wipe s', 'place',
      'write <h1>Hi</h1>|Cake <s>9</s> 5<br>|Tea *</s>', 'run <h1>Hi</h1>|Cake <s>9</s> 5<br>|Tea',
    ])
    expect(tags()).toHaveLength(0)
  })

  it('is not first time after a wrong one', async () => {
    tags()[0].click()
    await settle()
    tags()[3].click()
    await settle()
    expect(stage.log).toContain('solved false')
  })

  it('takes no second tap while an answer is being shown', async () => {
    stage.hold()
    tags()[0].click()
    tags()[3].click()
    await settle()
    expect(stage.log).not.toContain('solved false')
    stage.release()
    await settle()
    tags()[3].click()
    await settle()
    expect(stage.log).toContain('solved false')
  })
})

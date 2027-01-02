import { describe, expect, it } from 'vitest'
import { paint, tagsOf, writeCode } from './codePanel'

const painted = (text: string, fresh?: string): string => {
  const host = document.createElement('div')
  host.append(paint(text, fresh))
  return host.innerHTML
}

describe('code in the panel', () => {
  it('is text, with its tags coloured', () => {
    expect(painted('a <b>x</b> & y')).toBe('a <b>&lt;b&gt;</b>x<b>&lt;/b&gt;</b> &amp; y')
  })

  it('has the tags of the new piece lit, and only those', () => {
    expect(painted('Cake <s>9</s> 5<br>', '<s>9</s>')).toBe(
      'Cake <b class="new">&lt;s&gt;</b>9<b class="new">&lt;/s&gt;</b> 5<b>&lt;br&gt;</b>',
    )
  })

  it('has a new piece without tags lit whole, also inside a tag', () => {
    expect(painted('Tea 5', 'Tea')).toBe('<span class="new">Tea</span> 5')
    expect(painted('<p style="color: red">', 'red')).toBe('<b>&lt;p style="color: <span class="new">red</span>"&gt;</b>')
  })

  it('shows a tag that is being typed as one', () => {
    expect(painted('Cake <s')).toBe('Cake <b>&lt;s</b>')
  })

  it('stands in one element for each line', () => {
    const panel = document.createElement('div')
    writeCode(panel, ['a', 'b'], [1, 'b'])
    expect([...panel.children].map((line) => [line.className, line.textContent])).toEqual([['ln', 'a'], ['ln', 'b']])
    expect(panel.querySelector('.new')!.textContent).toBe('b')
  })
})

describe('the tags of a line', () => {
  it('are counted as the script counts them', () => {
    expect(tagsOf('Cake <s>9<s> 5<br>')).toEqual(['<s>', '<s>', '<br>'])
    expect(tagsOf('Tea')).toEqual([])
  })
})

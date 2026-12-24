import { render, screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { PORTRAITS } from '../tutor/portraits'
import WelcomeScreen, { type WelcomeScreenData } from './WelcomeScreen'

const show = (data: Partial<WelcomeScreenData>, chapters: { title: string }[] = []) =>
  render(<WelcomeScreen screen={{ title: 'A screen', ...data }} chapters={chapters} />)

const sources = (container: HTMLElement) =>
  [...container.querySelectorAll('img')].map((img) => img.getAttribute('src'))

describe('WelcomeScreen', () => {
  it('draws the text, then the extra, then the rest of the text', () => {
    const { container } = show({
      text: ['First.', 'Second.'],
      points: [{ title: 'A point', text: 'Its text.' }],
      more_text: ['Last.'],
    })
    expect([...container.querySelectorAll('p, h2')].map((node) => node.textContent)).toEqual([
      'First.',
      'Second.',
      'A point',
      'Its text.',
      'Last.',
    ])
  })

  it('writes text as text, not HTML', () => {
    show({ text: ['Use <b> for bold.'] })
    expect(screen.getByText('Use <b> for bold.')).toBeTruthy()
  })

  it('draws pictures as decoration', () => {
    const { container } = show({ pictures: ['robot', 'joe'] })
    expect(sources(container)).toEqual([PORTRAITS.robot, PORTRAITS.joe])
    expect(screen.queryAllByRole('img')).toEqual([])
    expect([...container.querySelectorAll('img')].every((img) => img.getAttribute('alt') === '')).toBe(true)
  })

  it.each(['no-such-tutor', 'constructor', 'toString', '__proto__'])('draws nothing for the picture id %s', (id) => {
    const { container } = show({ pictures: [id, 'orb'] })
    expect(sources(container)).toEqual([PORTRAITS.orb])
  })

  it('leaves out the picture band when it knows none of the pictures', () => {
    const { container } = show({ pictures: ['constructor'] })
    expect(container.firstElementChild?.childElementCount).toBe(0)
  })

  it('draws an example as one named picture whose link cannot be reached', () => {
    const { container } = show({
      example: {
        before: 'Bread <today>',
        after: '<h2>Bread</h2><p><a href="/x">Order</a></p><script>bad()</script>',
        label: 'Text becomes a page',
      },
    })
    const example = screen.getByRole('img', { name: 'Text becomes a page' })
    expect(within(example).getByText('Bread <today>')).toBeTruthy()
    const link = within(example).getByText('Order')
    expect(link.tagName).toBe('A')
    // `inert` takes everything inside out of the tab order and off the pointer.
    const inert = link.closest('[inert]')
    expect(inert).not.toBeNull()
    // Not on the picture itself: that would hide its name too.
    expect(example.closest('[inert]')).toBeNull()
    expect(container.querySelector('script')).toBeNull()
  })

  it("lists the course's own chapters in order", () => {
    show({ chapters: true }, [{ title: 'Text' }, { title: 'Lists' }])
    const list = screen.getByRole('list')
    expect(list.tagName).toBe('OL')
    const items = within(list).getAllByRole('listitem')
    expect(items).toHaveLength(2)
    expect(within(items[0]).getByText('Text')).toBeTruthy()
    expect(within(items[1]).getByText('Lists')).toBeTruthy()
  })

  it('draws no list for a course without chapters, nor on a screen that does not ask', () => {
    show({ chapters: true })
    show({ text: ['Hello.'] }, [{ title: 'Text' }])
    expect(screen.queryByRole('list')).toBeNull()
  })

  it('gives each point a heading', () => {
    show({ points: [{ title: 'Stop', text: 'Any time.' }, { title: 'Try', text: 'Again.' }] })
    expect(screen.getAllByRole('heading', { level: 2 }).map((node) => node.textContent)).toEqual(['Stop', 'Try'])
    expect(screen.getByText('Any time.')).toBeTruthy()
  })

  it('shows people by name, with or without a picture it knows', () => {
    const { container } = show({
      people: [
        { name: 'Ann', picture: 'shard', line: 'bakes' },
        { name: 'Bo', picture: 'constructor', line: 'sweeps' },
      ],
    })
    const people = screen.getAllByRole('listitem')
    expect(people.map((person) => person.textContent)).toEqual(['Annbakes', 'Bosweeps'])
    expect(sources(container)).toEqual([PORTRAITS.shard])
    expect(screen.queryAllByRole('img')).toEqual([])
  })
})

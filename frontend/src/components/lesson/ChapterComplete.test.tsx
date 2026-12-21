import { fireEvent, render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { describe, expect, it, vi } from 'vitest'
import ChapterComplete from './ChapterComplete'

type Props = Parameters<typeof ChapterComplete>[0]

function show(props: Partial<Props> = {}) {
  const onClose = vi.fn()
  render(
    <MemoryRouter>
      <ChapterComplete
        open
        chapterNumber={2}
        chapterTitle="Forms"
        skills={[{ name: 'Label an input' }, { name: 'Group fields' }]}
        nextHref="/courses/html/lessons/tables"
        onClose={onClose}
        {...props}
      />
    </MemoryRouter>
  )
  return { onClose }
}

describe('ChapterComplete', () => {
  it('names the chapter and its skills', () => {
    show()
    const dialog = screen.getByRole('dialog', { name: 'Chapter 2 complete: Forms' })
    expect(dialog.getAttribute('aria-modal')).toBe('true')
    expect(within(dialog).getByRole('heading', { name: 'Skills practised' })).toBeTruthy()
    const skills = within(dialog).getAllByRole('listitem').map((item) => item.textContent)
    expect(skills).toEqual(['Label an input', 'Group fields'])
    expect(dialog.textContent).not.toMatch(/fail|score|pass/i)
  })

  it('links Next chapter to the next lesson', () => {
    show()
    const next = screen.getByRole('link', { name: 'Next chapter' })
    expect(next.getAttribute('href')).toBe('/courses/html/lessons/tables')
    expect(document.activeElement).toBe(next)
  })

  it('hides Next chapter when there is none', () => {
    show({ nextHref: null })
    expect(screen.queryByRole('link', { name: 'Next chapter' })).toBeNull()
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Close' }))
  })

  it('closes on Escape', () => {
    const { onClose } = show()
    fireEvent.keyDown(document, { key: 'Escape' })
    expect(onClose).toHaveBeenCalledTimes(1)
  })

  it('renders nothing when closed', () => {
    show({ open: false })
    expect(screen.queryByRole('dialog')).toBeNull()
  })
})

import { describe, expect, it } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'
import AuthorHints from './AuthorHints'

const show = () => fireEvent.click(screen.getByRole('button', { name: 'Show a hint' }))

describe('AuthorHints', () => {
  it('shows a plain hint as written', () => {
    const content = "type(5) prints <class 'int'>\nput it in {{BLANK_1}}"
    const { container } = render(<AuthorHints hints={[{ content, plain: true }]} />)
    show()
    expect(container.querySelector('li p')?.textContent).toBe(content)
  })

  it('renders other hints as sanitised HTML', () => {
    const content = '<strong>Bold</strong><script>alert(1)</script>'
    const { container } = render(<AuthorHints hints={[{ content }]} />)
    show()
    expect(container.querySelector('li strong')?.textContent).toBe('Bold')
    expect(container.querySelector('script')).toBeNull()
  })

  it('reveals one hint per click, in order, and needs no timer', () => {
    render(<AuthorHints hints={[{ title: 'One', content: 'First.' }, { content: 'Second.' }]} />)
    expect(screen.queryByText('First.')).toBeNull()
    show()
    expect(screen.getByText('First.')).toBeTruthy()
    expect(screen.queryByText('Second.')).toBeNull()
    show()
    expect(screen.getByText('Second.')).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Show a hint' })).toBeNull()
  })

  it('keeps the live list in place before the first hint and focuses the last one', () => {
    render(<AuthorHints hints={[{ content: 'Only.' }]} />)
    expect(screen.getByRole('list')).toBeTruthy()
    const btn = screen.getByRole('button', { name: 'Show a hint' })
    btn.focus()
    fireEvent.click(btn)
    expect(document.activeElement).toBe(screen.getByRole('listitem'))
  })

  it('draws nothing without hints, and no warm colours with them', () => {
    const { container, rerender } = render(<AuthorHints hints={[]} />)
    expect(container.innerHTML).toBe('')
    rerender(<AuthorHints hints={[{ content: 'A.' }]} />)
    show()
    expect(container.innerHTML).not.toMatch(/purple|orange|amber|yellow/)
  })
})

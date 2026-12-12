import { render, cleanup, fireEvent } from '@testing-library/react'
import { describe, it, expect, vi, afterEach } from 'vitest'

vi.mock('../contexts/ThemeContext', () => ({ useTheme: () => ({ theme: 'frost' }) }))

const { default: ReviewPane } = await import('./ReviewPane')

afterEach(cleanup)

const deletedText = () => document.querySelector('.cm-deletedChunk')?.textContent ?? null

describe('ReviewPane with the real CodeMirror', () => {
  it('shows what the suggestion takes out of a changed file', () => {
    render(<ReviewPane current={'a {}\n'} name="style.css" suggested={'b {}\n'} onApply={vi.fn()} onClose={vi.fn()} />)
    expect(document.querySelector('.cm-merge-b')).toBeTruthy()
    expect(deletedText()).toContain('a {}')
    const content = document.querySelector('.cm-content') as HTMLElement
    expect(content.getAttribute('aria-label')).toBe('Suggested version of style.css')
    expect(content.getAttribute('contenteditable')).toBe('false')
    // Accept and reject controls stay off: the review only shows.
    expect(document.querySelector('.cm-chunkButtons')).toBeNull()
  })

  it('shows a new file without a merge view', () => {
    render(<ReviewPane current={null} name="about.html" suggested="<h1>About</h1>" onApply={vi.fn()} onClose={vi.fn()} />)
    expect(document.querySelector('.cm-merge-b')).toBeNull()
    expect(document.querySelector('.cm-deletedChunk')).toBeNull()
    expect(document.querySelector('.cm-content')?.textContent).toBe('<h1>About</h1>')
  })

  it('compares against the file as it is now when it changes under the review', () => {
    const view = render(
      <ReviewPane current={'a {}\n'} name="style.css" suggested={'b {}\n'} onApply={vi.fn()} onClose={vi.fn()} />,
    )
    expect(deletedText()).toContain('a {}')
    view.rerender(<ReviewPane current={'c {}\n'} name="style.css" suggested={'b {}\n'} onApply={vi.fn()} onClose={vi.fn()} />)
    expect(deletedText()).toContain('c {}')
    expect(deletedText()).not.toContain('a {}')
  })

  it('lets Tab leave the read-only editor', () => {
    render(<ReviewPane current={'a {}\n'} name="style.css" suggested={'b {}\n'} onApply={vi.fn()} onClose={vi.fn()} />)
    const content = document.querySelector('.cm-content') as HTMLElement
    content.focus()
    expect(fireEvent.keyDown(content, { key: 'Tab', code: 'Tab', keyCode: 9 })).toBe(true)
  })
})

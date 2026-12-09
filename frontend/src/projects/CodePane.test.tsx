import { render, screen, cleanup, fireEvent } from '@testing-library/react'
import { describe, it, expect, vi, afterEach } from 'vitest'

const seen: { extensions: unknown[] }[] = []
vi.mock('@uiw/react-codemirror', () => ({
  default: ({ value, onChange, extensions }: { value: string; onChange: (text: string) => void; extensions: unknown[] }) => (
    seen.push({ extensions }),
    <textarea aria-label="editor" value={value} onChange={(e) => onChange(e.target.value)} />
  ),
}))
vi.mock('../contexts/ThemeContext', () => ({ useTheme: () => ({ theme: 'frost' }) }))

const { default: CodePane, languageFor } = await import('./CodePane')

afterEach(cleanup)

describe('languageFor', () => {
  it.each([
    ['index.html', 'html'],
    ['style.css', 'css'],
    ['script.js', 'javascript'],
    ['SCRIPT.JS', 'javascript'],
    ['data.json', 'plain'],
    ['notes.txt', 'plain'],
    ['logo.svg', 'plain'],
    ['README', 'plain'],
  ])('%s is %s', (name, language) => {
    expect(languageFor(name)).toBe(language)
  })
})

describe('CodePane', () => {
  const files = [
    { id: 1, name: 'index.html', content: '<h1>Hi</h1>', updated_at: '' },
    { id: 2, name: 'style.css', content: 'h1 {}', updated_at: '' },
  ]

  it('calls edit with the file id and the new text', () => {
    const onEdit = vi.fn()
    render(<CodePane files={files} activeId={2} onEdit={onEdit} />)
    const [, css] = screen.getAllByLabelText('editor', { selector: 'textarea' })
    fireEvent.change(css, { target: { value: 'h1 { color: red }' } })
    expect(onEdit).toHaveBeenCalledWith(2, 'h1 { color: red }')
  })

  it('keeps every open file mounted and hides the inactive ones', () => {
    render(<CodePane files={files} activeId={1} onEdit={vi.fn()} />)
    const editors = document.querySelectorAll('textarea')
    expect(editors).toHaveLength(2)
    expect((editors[0].parentElement as HTMLElement).hidden).toBe(false)
    expect((editors[1].parentElement as HTMLElement).hidden).toBe(true)
  })

  it('has the escape-hatch help text', () => {
    render(<CodePane files={files} activeId={1} onEdit={vi.fn()} />)
    const help = document.getElementById('editor-help') as HTMLElement
    expect(help.textContent).toBe('Press Escape, then Tab, to leave the editor')
    // Shown to everyone: sighted keyboard users need the way out too.
    expect(help.className).not.toContain('sr-only')
    expect(help.className).toContain('shrink-0')
  })

  it('picks the language from the file name, and follows a rename', () => {
    const languageOf = () => {
      const first = seen[seen.length - 1].extensions[0] as { language?: { name: string } } | unknown[]
      return Array.isArray(first) ? 'plain' : first.language?.name
    }
    const one = (name: string) => [{ id: 1, name, content: '', updated_at: '' }]
    const view = render(<CodePane files={one('a.html')} activeId={1} onEdit={vi.fn()} />)
    expect(languageOf()).toBe('html')
    view.rerender(<CodePane files={one('a.css')} activeId={1} onEdit={vi.fn()} />)
    expect(languageOf()).toBe('css')
    view.rerender(<CodePane files={one('a.js')} activeId={1} onEdit={vi.fn()} />)
    expect(languageOf()).toBe('javascript')
    view.rerender(<CodePane files={one('a.txt')} activeId={1} onEdit={vi.fn()} />)
    expect(languageOf()).toBe('plain')
  })
})

import { render, screen, cleanup } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, it, expect, vi, afterEach } from 'vitest'
import { EditorState } from '@codemirror/state'
import type { Extension } from '@codemirror/state'
import { EditorView } from '@codemirror/view'

type EditorProps = { value: string; extensions: unknown[]; editable?: boolean; readOnly?: boolean }
const seen: EditorProps[] = []
vi.mock('@uiw/react-codemirror', () => ({
  default: (props: EditorProps) => (seen.push(props), <pre aria-label="review editor">{props.value}</pre>),
}))
vi.mock('../contexts/ThemeContext', () => ({ useTheme: () => ({ theme: 'frost' }) }))

const { default: ReviewPane } = await import('./ReviewPane')

afterEach(() => {
  cleanup()
  seen.length = 0
})

// The unified merge view adds the `cm-merge-b` class to the editor; a state built from the
// extensions tells whether it is among them.
function hasMergeView(extensions: unknown[]): boolean {
  const state = EditorState.create({ extensions: extensions as Extension[] })
  return state.facet(EditorView.editorAttributes).some((attrs) => typeof attrs !== 'function' && (attrs.class ?? '').includes('cm-merge-b'))
}

describe('ReviewPane', () => {
  it('shows a new file as plain text, read-only, with no merge view', () => {
    render(<ReviewPane current={null} name="about.html" suggested="<h1>About</h1>" onApply={vi.fn()} onClose={vi.fn()} />)
    const props = seen[seen.length - 1]
    expect(props.value).toBe('<h1>About</h1>')
    expect(props.editable).toBe(false)
    expect(props.readOnly).toBe(true)
    expect(hasMergeView(props.extensions)).toBe(false)
    expect(screen.getByText('about.html')).toBeTruthy()
  })

  it('shows a changed file over the merge view against the current content', () => {
    render(<ReviewPane current="a {}" name="style.css" suggested="b {}" onApply={vi.fn()} onClose={vi.fn()} />)
    const props = seen[seen.length - 1]
    expect(props.value).toBe('b {}')
    expect(props.editable).toBe(false)
    expect(props.readOnly).toBe(true)
    expect(hasMergeView(props.extensions)).toBe(true)
  })

  it('fires Apply and Close', async () => {
    const onApply = vi.fn()
    const onClose = vi.fn()
    render(<ReviewPane current="a {}" name="style.css" suggested="b {}" onApply={onApply} onClose={onClose} />)
    await userEvent.click(screen.getByRole('button', { name: 'Apply' }))
    expect(onApply).toHaveBeenCalledTimes(1)
    await userEvent.click(screen.getByRole('button', { name: 'Close' }))
    expect(onClose).toHaveBeenCalledTimes(1)
  })

  it('says the file is already in the project instead of offering Apply', () => {
    render(<ReviewPane current="b {}" name="style.css" suggested="b {}" same onApply={vi.fn()} onClose={vi.fn()} />)
    expect(screen.queryByRole('button', { name: 'Apply' })).toBeNull()
    expect(screen.getByText('Already in your project')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Close' })).toBeTruthy()
  })

  it('gives its buttons a touch-sized height and a visible focus style', () => {
    render(<ReviewPane current="a {}" name="style.css" suggested="b {}" onApply={vi.fn()} onClose={vi.fn()} />)
    for (const name of ['Apply', 'Close']) {
      const button = screen.getByRole('button', { name })
      expect(button.className).toContain('min-h-11')
      expect(button.className).toContain('focus-visible:outline-focus')
    }
  })
})

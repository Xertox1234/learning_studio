import { render, screen, cleanup } from '@testing-library/react'
import { describe, it, expect, vi, afterEach } from 'vitest'

vi.mock('../contexts/ThemeContext', () => ({ useTheme: () => ({ theme: 'frost' }) }))

const { default: CodePane } = await import('./CodePane')

afterEach(cleanup)

describe('CodePane with the real CodeMirror', () => {
  it('puts the label and the help text on the editable element', () => {
    render(
      <CodePane
        files={[{ id: 1, name: 'index.html', content: '<h1>Hi</h1>', updated_at: '' }]}
        activeId={1}
        onEdit={vi.fn()}
      />,
    )
    const content = document.querySelector('.cm-content') as HTMLElement
    expect(content).toBeTruthy()
    expect(content.getAttribute('aria-describedby')).toBe('editor-help')
    expect(content.getAttribute('aria-label')).toBe('Code of index.html')
    expect(screen.getByText('Press Escape, then Tab, to leave the editor').id).toBe('editor-help')
  })
})

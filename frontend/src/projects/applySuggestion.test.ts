import { describe, it, expect, vi } from 'vitest'
import { applySuggestion, suggestionState } from './applySuggestion'
import type { ProjectFile } from './types'

const file = (id: number, name: string, content: string): ProjectFile => ({ id, name, content, updated_at: '' })

function target(files: ProjectFile[], refusal: string | null = null) {
  return {
    files,
    edit: vi.fn<(id: number, content: string) => void>(),
    open: vi.fn<(id: number) => void>(),
    addFile: vi.fn<(name: string, content?: string) => Promise<string | null>>().mockResolvedValue(refusal),
  }
}

describe('applySuggestion', () => {
  it('replaces a file matched by name ignoring case and returns its old content', async () => {
    const p = target([file(1, 'index.html', '<p>'), file(2, 'Style.css', 'a {}')])
    const result = await applySuggestion(p, { name: 'style.CSS', content: 'b {}' })
    expect(result).toEqual({ ok: true, undo: { fileId: 2, content: 'a {}' } })
    expect(p.edit).toHaveBeenCalledWith(2, 'b {}')
    expect(p.open).toHaveBeenCalledWith(2)
    expect(p.addFile).not.toHaveBeenCalled()
  })

  it('creates the file when no file has that name', async () => {
    const p = target([file(1, 'index.html', '<p>')])
    const result = await applySuggestion(p, { name: 'about.html', content: '<h1>' })
    expect(result).toEqual({ ok: true, undo: null })
    expect(p.addFile).toHaveBeenCalledWith('about.html', '<h1>')
    expect(p.edit).not.toHaveBeenCalled()
  })

  it('creates the file when the one it was meant for has been renamed', async () => {
    // The reply suggested style.css; the learner has since renamed it to main.css.
    const p = target([file(2, 'main.css', 'a {}')])
    const result = await applySuggestion(p, { name: 'style.css', content: 'b {}' })
    expect(result).toEqual({ ok: true, undo: null })
    expect(p.addFile).toHaveBeenCalledWith('style.css', 'b {}')
    expect(p.edit).not.toHaveBeenCalled()
  })

  it('returns the refusal sentence and neither edits nor opens', async () => {
    const p = target([file(1, 'index.html', '')], 'A project can have up to 20 files.')
    const result = await applySuggestion(p, { name: 'new.js', content: 'x' })
    expect(result).toEqual({ ok: false, error: 'A project can have up to 20 files.' })
    expect(p.edit).not.toHaveBeenCalled()
    expect(p.open).not.toHaveBeenCalled()
  })
})

describe('suggestionState', () => {
  const files = [file(1, 'index.html', '<p>'), file(2, 'style.css', 'a {}')]

  it('is new when no file has that name', () => {
    expect(suggestionState(files, { name: 'about.html', content: '' })).toBe('new')
  })

  it('is changed when the file differs', () => {
    expect(suggestionState(files, { name: 'STYLE.css', content: 'b {}' })).toBe('changed')
  })

  it('is same when the file already equals the suggestion', () => {
    expect(suggestionState(files, { name: 'Index.HTML', content: '<p>' })).toBe('same')
  })
})

import { render, screen, cleanup, within, act } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import type { ProjectFile } from './types'

const mockHook = vi.fn()
vi.mock('./useProject', () => ({ useProject: (id: number) => mockHook(id) }))
vi.mock('./CodePane', () => ({
  default: ({ files, activeId, onEdit }: { files: ProjectFile[]; activeId: number | null; onEdit: (id: number, t: string) => void }) => (
    <div data-testid="code-pane">
      {files.map((f) => (
        <textarea key={f.id} aria-label={`editor ${f.name}`} hidden={f.id !== activeId} value={f.content} onChange={(e) => onEdit(f.id, e.target.value)} />
      ))}
    </div>
  ),
}))

const { default: WorkspacePage } = await import('./WorkspacePage')

const file = (id: number, name: string): ProjectFile => ({ id, name, content: `content ${name}`, updated_at: '' })
const FILES = [file(1, 'index.html'), file(2, 'style.css'), file(3, 'script.js')]

function build(overrides: Record<string, unknown> = {}) {
  return {
    status: 'ready',
    project: { id: 7, name: 'My page', kind: 'web', updated_at: '', files: FILES },
    openIds: [1, 2],
    activeId: 1,
    save: { state: 'saved' },
    open: vi.fn(),
    close: vi.fn(),
    edit: vi.fn(),
    addFile: vi.fn().mockResolvedValue(null),
    renameFile: vi.fn().mockResolvedValue(null),
    removeFile: vi.fn().mockResolvedValue(null),
    rename: vi.fn().mockResolvedValue(null),
    retry: vi.fn(),
    flush: vi.fn().mockResolvedValue(undefined),
    ...overrides,
  }
}

function renderAt(path = '/projects/7') {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/projects" element={<p>list page</p>} />
        <Route path="/projects/:id" element={<WorkspacePage />} />
      </Routes>
    </MemoryRouter>,
  )
}

beforeEach(() => mockHook.mockReset())
afterEach(cleanup)

describe('top bar', () => {
  it('shows the name and the save state in a status region', () => {
    mockHook.mockReturnValue(build({ save: { state: 'saving' } }))
    renderAt()
    expect(screen.getByText('My page')).toBeTruthy()
    expect(within(screen.getByRole('status')).getByText('Saving…')).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Try again' })).toBeNull()
  })

  it('shows Saved', () => {
    mockHook.mockReturnValue(build())
    renderAt()
    expect(screen.getByRole('status').textContent).toBe('Saved')
  })

  it('shows Not saved with Try again, which calls retry', async () => {
    const hook = build({ save: { state: 'failed', error: 'That file is too large.' } })
    mockHook.mockReturnValue(hook)
    renderAt()
    expect(screen.getByRole('status').textContent).toContain('Not saved')
    expect(screen.getByRole('status').textContent).toContain('That file is too large.')
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }))
    expect(hook.retry).toHaveBeenCalledTimes(1)
  })

  it('renames the project in place and shows a refusal', async () => {
    const hook = build({ rename: vi.fn().mockResolvedValueOnce('Give the project a name.').mockResolvedValue(null) })
    mockHook.mockReturnValue(hook)
    renderAt()
    await userEvent.click(screen.getByRole('button', { name: 'Rename My page' }))
    const field = screen.getByLabelText('Project name')
    await userEvent.clear(field)
    await userEvent.type(field, 'x{Enter}')
    expect((await screen.findByRole('alert')).textContent).toBe('Give the project a name.')
    await userEvent.keyboard('{Enter}')
    expect(hook.rename).toHaveBeenCalledTimes(2)
    await screen.findByRole('button', { name: 'Rename My page' })
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Rename My page' }))
  })
})

describe('leaving with the back link', () => {
  it('is a plain link when everything is saved', async () => {
    const hook = build()
    mockHook.mockReturnValue(hook)
    renderAt()
    await userEvent.click(screen.getByRole('link', { name: 'My projects' }))
    expect(screen.getByText('list page')).toBeTruthy()
    expect(hook.flush).not.toHaveBeenCalled()
  })

  it('flushes, stays, and goes once the save finishes', async () => {
    const hook = build({ save: { state: 'saving' } })
    mockHook.mockReturnValue(hook)
    const { rerender } = renderAt()
    await userEvent.click(screen.getByRole('link', { name: 'My projects' }))
    expect(hook.flush).toHaveBeenCalledTimes(1)
    expect(screen.queryByText('list page')).toBeNull()
    mockHook.mockReturnValue({ ...hook, save: { state: 'saved' } })
    rerender(
      <MemoryRouter initialEntries={['/projects/7']}>
        <Routes>
          <Route path="/projects" element={<p>list page</p>} />
          <Route path="/projects/:id" element={<WorkspacePage />} />
        </Routes>
      </MemoryRouter>,
    )
    expect(await screen.findByText('list page')).toBeTruthy()
  })

  it('stays when the save fails, showing Not saved and Try again', async () => {
    const hook = build({ save: { state: 'saving' } })
    mockHook.mockReturnValue(hook)
    const view = renderAt()
    await userEvent.click(screen.getByRole('link', { name: 'My projects' }))
    mockHook.mockReturnValue({ ...hook, save: { state: 'failed', error: 'Could not save.' } })
    view.rerender(
      <MemoryRouter initialEntries={['/projects/7']}>
        <Routes>
          <Route path="/projects" element={<p>list page</p>} />
          <Route path="/projects/:id" element={<WorkspacePage />} />
        </Routes>
      </MemoryRouter>,
    )
    expect(screen.queryByText('list page')).toBeNull()
    expect(screen.getByRole('status').textContent).toContain('Not saved')
    expect(screen.getByRole('button', { name: 'Try again' })).toBeTruthy()
  })
})

describe('files and tabs', () => {
  it('lists the files and opens one on click', async () => {
    const hook = build()
    mockHook.mockReturnValue(hook)
    renderAt()
    const list = screen.getByRole('region', { name: 'Files' })
    expect(within(list).getAllByRole('listitem')).toHaveLength(3)
    await userEvent.click(within(list).getByRole('button', { name: 'script.js' }))
    expect(hook.open).toHaveBeenCalledWith(3)
  })

  it('uses the tabs pattern and the arrow keys move and select', async () => {
    const hook = build()
    mockHook.mockReturnValue(hook)
    renderAt()
    const tablist = screen.getByRole('tablist')
    const tabs = within(tablist).getAllByRole('tab')
    expect(tabs.map((t) => t.textContent)).toEqual(['index.html', 'style.css'])
    expect(tabs[0].getAttribute('aria-selected')).toBe('true')
    expect(tabs[0].tabIndex).toBe(0)
    expect(tabs[1].tabIndex).toBe(-1)
    const panel = screen.getByRole('tabpanel')
    expect(panel.getAttribute('aria-labelledby')).toBe(tabs[0].id)
    tabs[0].focus()
    await userEvent.keyboard('{ArrowRight}')
    expect(hook.open).toHaveBeenLastCalledWith(2)
    expect(document.activeElement).toBe(tabs[1])
    await userEvent.keyboard('{ArrowLeft}')
    expect(hook.open).toHaveBeenLastCalledWith(1)
    await userEvent.keyboard('{End}')
    expect(hook.open).toHaveBeenLastCalledWith(2)
    await userEvent.keyboard('{Home}')
    expect(hook.open).toHaveBeenLastCalledWith(1)
  })

  it('closing a tab closes it and never deletes the file', async () => {
    const hook = build()
    mockHook.mockReturnValue(hook)
    renderAt()
    await userEvent.click(screen.getByRole('button', { name: 'Close style.css' }))
    expect(hook.close).toHaveBeenCalledWith(2)
    expect(hook.removeFile).not.toHaveBeenCalled()
  })

  it('moves focus to the next tab after a tab is closed', async () => {
    const hook = build()
    mockHook.mockReturnValue(hook)
    const view = renderAt()
    await userEvent.click(screen.getByRole('button', { name: 'Close index.html' }))
    mockHook.mockReturnValue({ ...hook, openIds: [2], activeId: 2 })
    view.rerender(
      <MemoryRouter initialEntries={['/projects/7']}>
        <Routes>
          <Route path="/projects/:id" element={<WorkspacePage />} />
        </Routes>
      </MemoryRouter>,
    )
    expect(document.activeElement).toBe(screen.getByRole('tab', { name: 'style.css' }))
  })

  it('passes edits from the editor to edit(fileId, text)', async () => {
    const hook = build()
    mockHook.mockReturnValue(hook)
    renderAt()
    await userEvent.type(screen.getByLabelText('editor index.html'), '!')
    expect(hook.edit).toHaveBeenCalledWith(1, 'content index.html!')
  })

  it('collapses the file panel; the toggle has aria-expanded', async () => {
    mockHook.mockReturnValue(build())
    renderAt()
    const toggle = screen.getByRole('button', { name: 'Hide files' })
    expect(toggle.getAttribute('aria-expanded')).toBe('true')
    await userEvent.click(toggle)
    const collapsed = screen.getByRole('button', { name: 'Files' })
    expect(collapsed.getAttribute('aria-expanded')).toBe('false')
    expect(screen.queryByRole('button', { name: 'script.js' })).toBeNull()
  })

})

describe('states', () => {
  it('says so when the project is missing', () => {
    mockHook.mockReturnValue(build({ status: 'missing', project: null }))
    renderAt()
    expect(screen.getByText('This project does not exist.')).toBeTruthy()
    expect(screen.getByRole('link', { name: 'My projects' }).getAttribute('href')).toBe('/projects')
  })

  it.each(['abc', '0', '-3', '1.5'])('treats the id %s as a missing project without loading', (id) => {
    renderAt(`/projects/${id}`)
    expect(screen.getByText('This project does not exist.')).toBeTruthy()
    expect(mockHook).not.toHaveBeenCalled()
  })

  it('shows a loading line while the project loads', () => {
    mockHook.mockReturnValue(build({ status: 'loading', project: null }))
    renderAt()
    expect(screen.getByRole('status').textContent).toBe('Loading your project…')
  })
})

describe('the preview pane', () => {
  it('shows the live preview in the right-hand slot, with the project flushed before a refresh', async () => {
    const hook = build()
    mockHook.mockReturnValue(hook)
    renderAt()
    const slot = screen.getByTestId('preview-slot')
    expect(within(slot).getByTitle('Preview of your page')).toBeTruthy()
    await userEvent.click(within(slot).getByRole('button', { name: 'Refresh preview' }))
    expect(hook.flush).toHaveBeenCalledTimes(1)
  })

  it('creates index.html through addFile when it is missing', async () => {
    const hook = build({
      project: { id: 7, name: 'My page', kind: 'web', updated_at: '', files: [file(2, 'style.css')] },
    })
    mockHook.mockReturnValue(hook)
    renderAt()
    await userEvent.click(screen.getByRole('button', { name: 'Create index.html' }))
    expect(hook.addFile).toHaveBeenCalledWith('index.html')
  })
})

describe('the phone layout', () => {
  type Listener = (e: { matches: boolean }) => void
  let listeners: Listener[]
  let matches: boolean

  beforeEach(() => {
    listeners = []
    matches = false
    window.matchMedia = vi.fn().mockImplementation((query: string) => ({
      get matches() {
        return matches
      },
      media: query,
      addEventListener: (_: string, l: Listener) => listeners.push(l),
      removeEventListener: (_: string, l: Listener) => {
        listeners = listeners.filter((x) => x !== l)
      },
    })) as unknown as typeof window.matchMedia
  })
  afterEach(() => {
    // @ts-expect-error jsdom has no matchMedia; restore that
    delete window.matchMedia
  })

  const paneOf = (el: HTMLElement) => el.closest('[data-pane]') as HTMLElement

  it('asks for the md breakpoint', () => {
    mockHook.mockReturnValue(build())
    renderAt()
    expect(window.matchMedia).toHaveBeenCalledWith('(min-width: 768px)')
  })

  it('shows one pane at a time, starting with Code', async () => {
    mockHook.mockReturnValue(build())
    renderAt()
    const files = screen.getByRole('button', { name: 'Files' })
    const code = screen.getByRole('button', { name: 'Code' })
    const preview = screen.getByRole('button', { name: 'Preview' })
    expect(code.getAttribute('aria-pressed')).toBe('true')
    expect(files.getAttribute('aria-pressed')).toBe('false')
    const editor = screen.getByLabelText('editor index.html')
    expect(paneOf(editor).hidden).toBe(false)
    expect(screen.getByTestId('preview-slot').hidden).toBe(true)
    expect(paneOf(screen.getByRole('button', { name: 'index.html', hidden: true })).hidden).toBe(true)

    await userEvent.click(preview)
    expect(preview.getAttribute('aria-pressed')).toBe('true')
    expect(code.getAttribute('aria-pressed')).toBe('false')
    expect(screen.getByTestId('preview-slot').hidden).toBe(false)
    expect(paneOf(editor).hidden).toBe(true)

    await userEvent.click(files)
    expect(files.getAttribute('aria-pressed')).toBe('true')
    expect(paneOf(screen.getByRole('button', { name: 'index.html' })).hidden).toBe(false)
    expect(screen.getByTestId('preview-slot').hidden).toBe(true)
  })

  it('keeps the editor and the running preview mounted while switching', async () => {
    mockHook.mockReturnValue(build())
    renderAt()
    const editor = screen.getByLabelText('editor index.html') as HTMLTextAreaElement
    const frame = screen.getByTitle('Preview of your page')
    await userEvent.click(screen.getByRole('button', { name: 'Preview' }))
    await userEvent.click(screen.getByRole('button', { name: 'Code' }))
    expect(screen.getByLabelText('editor index.html')).toBe(editor)
    expect(editor.value).toBe('content index.html')
    expect(screen.getByTitle('Preview of your page')).toBe(frame)
  })

  it('moves to Code when a file is chosen from the list', async () => {
    const hook = build()
    mockHook.mockReturnValue(hook)
    renderAt()
    await userEvent.click(screen.getByRole('button', { name: 'Files' }))
    await userEvent.click(screen.getByRole('button', { name: 'script.js' }))
    expect(hook.open).toHaveBeenCalledWith(3)
    expect(screen.getByRole('button', { name: 'Code' }).getAttribute('aria-pressed')).toBe('true')
  })

  it('shows every pane and no switcher on a wide screen, and follows changes', () => {
    mockHook.mockReturnValue(build())
    renderAt()
    expect(screen.getByRole('button', { name: 'Preview' })).toBeTruthy()
    matches = true
    act(() => listeners.forEach((l) => l({ matches: true })))
    expect(screen.queryByRole('button', { name: 'Preview', pressed: false })).toBeNull()
    expect(screen.getByTestId('preview-slot').hidden).toBe(false)
    expect(paneOf(screen.getByLabelText('editor index.html')).hidden).toBe(false)
  })

  it('stops listening when the page goes away', () => {
    mockHook.mockReturnValue(build())
    const view = renderAt()
    expect(listeners).toHaveLength(1)
    view.unmount()
    expect(listeners).toHaveLength(0)
  })
})

describe('without matchMedia', () => {
  it('shows every pane and no switcher', () => {
    mockHook.mockReturnValue(build())
    renderAt()
    expect(screen.queryByRole('button', { name: 'Code' })).toBeNull()
    expect(screen.getByTestId('preview-slot').hidden).toBe(false)
  })
})

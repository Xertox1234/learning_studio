import { render, screen, cleanup, within, act, fireEvent } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes, useNavigate } from 'react-router-dom'
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import type { ProjectFile } from './types'

const mockHook = vi.fn()
vi.mock('./useProject', () => ({ useProject: (id: number) => mockHook(id) }))
vi.mock('./CodePane', () => ({
  languageFor: () => 'plain',
  default: ({ files, activeId, onEdit }: { files: ProjectFile[]; activeId: number | null; onEdit: (id: number, t: string) => void }) => (
    <div data-testid="code-pane">
      {files.map((f) => (
        <textarea key={f.id} aria-label={`editor ${f.name}`} hidden={f.id !== activeId} value={f.content} onChange={(e) => onEdit(f.id, e.target.value)} />
      ))}
    </div>
  ),
}))

vi.mock('@uiw/react-codemirror', () => ({
  default: ({ value }: { value: string }) => <pre data-testid="review-editor">{value}</pre>,
}))
vi.mock('../contexts/ThemeContext', () => ({ useTheme: () => ({ theme: 'frost' }) }))
vi.mock('../contexts/AuthContext', () => ({ useAuth: () => ({ user: { can_use_ai: true } }) }))

// The chat as useProjectChat returns it: ready, with no messages unless a test sets some.
const chat = vi.hoisted(() => ({ messages: [] as unknown[] }))
vi.mock('./useProjectChat', () => ({
  useProjectChat: () => ({
    status: 'ready',
    messages: chat.messages,
    remaining: 10,
    waiting: false,
    slow: false,
    error: null,
    send: () => Promise.resolve(true),
  }),
}))

// The files every render hands the preview, to check a review never reaches it.
const previewFiles = vi.hoisted(() => ({ seen: [] as { name: string }[][] }))
vi.mock('./PreviewPane', async (importOriginal) => {
  const actual = await importOriginal<typeof import('./PreviewPane')>()
  const Real = actual.default
  return {
    default: (props: Parameters<typeof Real>[0]) => {
      previewFiles.seen.push(props.files)
      return <Real {...props} />
    },
  }
})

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
    settle: vi.fn().mockResolvedValue(true),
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

beforeEach(() => {
  mockHook.mockReset()
  chat.messages = []
  previewFiles.seen = []
})
afterEach(cleanup)

describe('top bar', () => {
  it('shows the name and the save state in a status region', () => {
    mockHook.mockReturnValue(build({ save: { state: 'saving' } }))
    renderAt()
    expect(within(screen.getByRole('banner')).getByText('My page')).toBeTruthy()
    expect(within(within(screen.getByRole('banner')).getByRole('status')).getByText('Saving…')).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Try again' })).toBeNull()
  })

  it('shows Saved', () => {
    mockHook.mockReturnValue(build())
    renderAt()
    expect(within(screen.getByRole('banner')).getByRole('status').textContent).toBe('Saved')
  })

  it('shows Not saved with Try again, which calls retry', async () => {
    const hook = build({ save: { state: 'failed', error: 'That file is too large.' } })
    mockHook.mockReturnValue(hook)
    renderAt()
    expect(within(screen.getByRole('banner')).getByRole('status').textContent).toContain('Not saved')
    expect(within(screen.getByRole('banner')).getByRole('status').textContent).toContain('That file is too large.')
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
    expect(within(screen.getByRole('banner')).getByRole('status').textContent).toContain('Not saved')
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
    const tablist = screen.getByRole('tablist', { name: 'Open tabs' })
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
    await userEvent.click(screen.getByLabelText('Close style.css'))
    expect(hook.close).toHaveBeenCalledWith(2)
    expect(hook.removeFile).not.toHaveBeenCalled()
  })

  it('moves focus to the next tab after a tab is closed', async () => {
    const hook = build()
    mockHook.mockReturnValue(hook)
    const view = renderAt()
    await userEvent.click(screen.getByRole('button', { name: 'Close index.html' }))
    expect(hook.close).toHaveBeenCalledWith(1)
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
    const toggle = screen.getByRole('button', { name: 'Files' })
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

  it('creates one media query list, however often it renders', () => {
    mockHook.mockReturnValue(build())
    const view = renderAt()
    view.rerender(
      <MemoryRouter initialEntries={['/projects/7']}>
        <Routes>
          <Route path="/projects/:id" element={<WorkspacePage />} />
        </Routes>
      </MemoryRouter>,
    )
    expect(window.matchMedia).toHaveBeenCalledTimes(1)
  })

  it('has exactly one button named Files', async () => {
    mockHook.mockReturnValue(build())
    renderAt()
    await userEvent.click(screen.getByRole('button', { name: 'Files' }))
    expect(screen.getAllByRole('button', { name: 'Files' })).toHaveLength(1)
  })

  it('keeps the Files toggle on a wide screen', () => {
    matches = true
    mockHook.mockReturnValue(build())
    renderAt()
    expect(screen.getAllByRole('button', { name: 'Files' })).toHaveLength(1)
    expect(screen.getByRole('button', { name: 'Files' }).getAttribute('aria-expanded')).toBe('true')
  })

  it('moves focus to the editor panel when a file is chosen from the list', async () => {
    mockHook.mockReturnValue(build())
    renderAt()
    await userEvent.click(screen.getByRole('button', { name: 'Files' }))
    await userEvent.click(screen.getByRole('button', { name: 'script.js' }))
    expect(document.activeElement).toBe(document.getElementById('editor-panel'))
  })

  it('a file chosen on a wide screen does not pull focus later on a phone', async () => {
    matches = true
    mockHook.mockReturnValue(build())
    renderAt()
    await userEvent.click(screen.getByRole('button', { name: 'script.js' }))
    matches = false
    act(() => listeners.forEach((l) => l({ matches: false })))
    await userEvent.click(screen.getByRole('button', { name: 'Files' }))
    const code = screen.getByRole('button', { name: 'Code' })
    await userEvent.click(code)
    expect(document.activeElement).toBe(code)
  })

  it('stops listening when the page goes away', () => {
    mockHook.mockReturnValue(build())
    const view = renderAt()
    expect(listeners).toHaveLength(1)
    view.unmount()
    expect(listeners).toHaveLength(0)
  })
})

describe('Create index.html', () => {
  const noIndex = { project: { id: 7, name: 'My page', kind: 'web', updated_at: '', files: [file(2, 'style.css')] } }

  it('shows the refusal in an alert and clears it on the next try', async () => {
    const addFile = vi.fn().mockResolvedValueOnce('A file with that name already exists.').mockResolvedValue(null)
    mockHook.mockReturnValue(build({ ...noIndex, addFile }))
    renderAt()
    await userEvent.click(screen.getByRole('button', { name: 'Create index.html' }))
    expect((await screen.findByRole('alert')).textContent).toBe('A file with that name already exists.')
    await userEvent.click(screen.getByRole('button', { name: 'Create index.html' }))
    expect(screen.queryByRole('alert')).toBeNull()
  })

  it('drops the alert once an index.html exists', async () => {
    const addFile = vi.fn().mockResolvedValue('Too many files.')
    mockHook.mockReturnValue(build({ ...noIndex, addFile }))
    const view = renderAt()
    await userEvent.click(screen.getByRole('button', { name: 'Create index.html' }))
    await screen.findByRole('alert')
    mockHook.mockReturnValue(build({ addFile }))
    view.rerender(
      <MemoryRouter initialEntries={['/projects/7']}>
        <Routes>
          <Route path="/projects/:id" element={<WorkspacePage />} />
        </Routes>
      </MemoryRouter>,
    )
    expect(screen.queryByRole('alert')).toBeNull()
    mockHook.mockReturnValue(build({ ...noIndex, addFile }))
    view.rerender(
      <MemoryRouter initialEntries={['/projects/7']}>
        <Routes>
          <Route path="/projects/:id" element={<WorkspacePage />} />
        </Routes>
      </MemoryRouter>,
    )
    expect(screen.queryByRole('alert')).toBeNull()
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

describe('fix round 1', () => {
  const rerenderWith = (view: ReturnType<typeof renderAt>, hook: unknown) => {
    mockHook.mockReturnValue(hook)
    view.rerender(
      <MemoryRouter initialEntries={['/projects/7']}>
        <Routes>
          <Route path="/projects" element={<p>list page</p>} />
          <Route path="/projects/:id" element={<WorkspacePage />} />
        </Routes>
      </MemoryRouter>,
    )
  }

  it('keeps the per-tab close marks out of the tab order; one real button after the tablist closes the active tab', async () => {
    const hook = build()
    mockHook.mockReturnValue(hook)
    renderAt()
    const close = screen.getByLabelText('Close style.css')
    expect(close.tabIndex).toBe(-1)
    expect(close.getAttribute('aria-hidden')).toBe('true')
    const real = screen.getByRole('button', { name: 'Close index.html' })
    expect(real.closest('[role="tablist"]')).toBeNull()
    expect(real.getAttribute('aria-hidden')).toBeNull()
    expect(real.textContent).not.toBe('')
    screen.getAllByRole('tab')[0].focus()
    await userEvent.tab()
    expect(document.activeElement).toBe(real)
    await userEvent.keyboard('{Enter}')
    expect(hook.close).toHaveBeenCalledWith(1)
    expect(hook.removeFile).not.toHaveBeenCalled()
  })

  it('still closes a tab with the mouse', async () => {
    const hook = build()
    mockHook.mockReturnValue(hook)
    renderAt()
    await userEvent.click(screen.getByLabelText('Close style.css'))
    expect(hook.close).toHaveBeenCalledWith(2)
  })

  it('Delete or Backspace on a focused tab closes it, and the file is never removed', async () => {
    const hook = build()
    mockHook.mockReturnValue(hook)
    renderAt()
    const tab = screen.getByRole('tab', { name: 'style.css' })
    expect(tab.getAttribute('aria-keyshortcuts')).toBe('Delete Backspace')
    expect(tab.getAttribute('title')).toBe('Press Delete to close this tab')
    expect(document.getElementById(tab.getAttribute('aria-describedby') as string)?.textContent).toBe(
      'Press Delete to close this tab',
    )
    tab.focus()
    await userEvent.keyboard('{Backspace}')
    expect(hook.close).toHaveBeenCalledWith(2)
    await userEvent.keyboard('{Delete}')
    expect(hook.close).toHaveBeenCalledTimes(2)
    expect(hook.removeFile).not.toHaveBeenCalled()
  })

  it('ignores tab arrow keys held with a modifier', async () => {
    const hook = build()
    mockHook.mockReturnValue(hook)
    renderAt()
    screen.getAllByRole('tab')[0].focus()
    await userEvent.keyboard('{Alt>}{ArrowRight}{/Alt}{Meta>}{ArrowRight}{/Meta}{Control>}{End}{/Control}')
    expect(hook.open).not.toHaveBeenCalled()
  })

  it.each([
    ['meta', { metaKey: true }],
    ['ctrl', { ctrlKey: true }],
    ['shift', { shiftKey: true }],
    ['alt', { altKey: true }],
  ])('does not hijack a %s-click on My projects while unsaved', (_name, modifier) => {
    const hook = build({ save: { state: 'saving' } })
    mockHook.mockReturnValue(hook)
    renderAt()
    const link = screen.getByRole('link', { name: 'My projects' })
    const notPrevented = fireEvent.click(link, modifier)
    expect(notPrevented).toBe(true)
    expect(hook.flush).not.toHaveBeenCalled()
  })

  it('My projects while Not saved tries again, waits, and leaves once saved', async () => {
    const hook = build({ save: { state: 'failed', error: 'Could not save.' } })
    mockHook.mockReturnValue(hook)
    const view = renderAt()
    await userEvent.click(screen.getByRole('link', { name: 'My projects' }))
    expect(hook.retry).toHaveBeenCalledTimes(1)
    expect(screen.queryByText('list page')).toBeNull()
    rerenderWith(view, { ...hook, save: { state: 'saving' } })
    expect(screen.queryByText('list page')).toBeNull()
    rerenderWith(view, { ...hook, save: { state: 'saved' } })
    expect(await screen.findByText('list page')).toBeTruthy()
  })

  it('My projects while Not saved stays, with focus on Try again, when the retry fails too', async () => {
    const hook = build({ save: { state: 'failed', error: 'Could not save.' } })
    mockHook.mockReturnValue(hook)
    const view = renderAt()
    await userEvent.click(screen.getByRole('link', { name: 'My projects' }))
    rerenderWith(view, { ...hook, save: { state: 'saving' } })
    rerenderWith(view, { ...hook, save: { state: 'failed', error: 'Could not save.' } })
    expect(screen.queryByText('list page')).toBeNull()
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Try again' }))
    rerenderWith(view, { ...hook, save: { state: 'saved' } })
    expect(screen.queryByText('list page')).toBeNull()
  })

  it('Try again hands focus to the project name once the retry is under way', async () => {
    const hook = build({ save: { state: 'failed', error: 'Could not save.' } })
    mockHook.mockReturnValue(hook)
    const view = renderAt()
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }))
    rerenderWith(view, { ...hook, save: { state: 'saving' } })
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Rename My page' }))
  })

  it('does not announce the autosave cycle, but keeps the status region', () => {
    mockHook.mockReturnValue(build({ save: { state: 'saving' } }))
    renderAt()
    expect(within(screen.getByRole('banner')).getByRole('status').getAttribute('aria-live')).toBe('off')
  })

  it('announces only Not saved, in a separate always-present region', () => {
    const hook = build()
    mockHook.mockReturnValue(hook)
    const view = renderAt()
    const status = within(screen.getByRole('banner')).getByRole('status')
    expect(status.getAttribute('aria-live')).toBe('off')
    const alert = screen.getByTestId('save-alert')
    expect(alert.getAttribute('aria-live')).toBe('assertive')
    expect(alert.className).toContain('sr-only')
    expect(alert.textContent).toBe('')
    rerenderWith(view, { ...hook, save: { state: 'failed', error: 'That file is too large.' } })
    expect(screen.getByTestId('save-alert')).toBe(alert)
    expect(alert.textContent).toBe('Not saved. That file is too large.')
    expect(within(screen.getByRole('banner')).getByRole('status').getAttribute('aria-live')).toBe('off')
    rerenderWith(view, { ...hook, save: { state: 'saving' } })
    rerenderWith(view, { ...hook, save: { state: 'saved' } })
    expect(alert.textContent).toBe('')
  })

  it('puts focus on the hidden heading when the project first appears', () => {
    mockHook.mockReturnValue(build())
    renderAt()
    expect(document.activeElement).toBe(screen.getByRole('heading', { level: 1, name: 'My page' }))
  })

  it('names the browser tab after the project and restores the old title', () => {
    document.title = 'Before'
    mockHook.mockReturnValue(build())
    const view = renderAt()
    expect(document.title).toBe('My page | Learning Studio')
    view.unmount()
    expect(document.title).toBe('Before')
  })

  it('wraps the loading and notice views in a main landmark with a heading', () => {
    mockHook.mockReturnValue(build({ status: 'loading', project: null }))
    const view = renderAt()
    expect(within(screen.getByRole('main')).getByRole('heading', { level: 1 })).toBeTruthy()
    rerenderWith(view, build({ status: 'missing', project: null }))
    expect(within(screen.getByRole('main')).getByRole('heading', { level: 1 })).toBeTruthy()
    expect(within(screen.getByRole('main')).getByText('This project does not exist.')).toBeTruthy()
  })

  it('marks the active file and the pressed pane by more than colour', async () => {
    window.matchMedia = vi.fn().mockReturnValue({ matches: false, addEventListener() {}, removeEventListener() {} }) as unknown as typeof window.matchMedia
    try {
      mockHook.mockReturnValue(build())
      renderAt()
      const code = screen.getByRole('button', { name: 'Code' })
      const files = screen.getByRole('button', { name: 'Files' })
      expect(code.className).toContain('border-b-2')
      expect(code.className).toContain('border-accent')
      expect(code.className).toContain('font-semibold')
      expect(files.className).toContain('border-b-2')
      expect(files.className).toContain('border-transparent')
      const activeRow = screen.getByRole('button', { name: 'index.html', hidden: true }).parentElement as HTMLElement
      const otherRow = screen.getByRole('button', { name: 'style.css', hidden: true }).parentElement as HTMLElement
      expect(activeRow.className).toContain('border-l-2')
      expect(activeRow.className).toContain('border-accent')
      expect(activeRow.className).toContain('font-semibold')
      expect(otherRow.className).toContain('border-l-2')
      expect(otherRow.className).toContain('border-transparent')
    } finally {
      // @ts-expect-error jsdom has no matchMedia; restore that
      delete window.matchMedia
    }
  })

  it('has a main landmark and a hidden heading with the project name', () => {
    mockHook.mockReturnValue(build())
    renderAt()
    const main = screen.getByRole('main')
    expect(within(main).getByRole('heading', { level: 1, name: 'My page' })).toBeTruthy()
  })

  it('shows no tablist and no tabpanel when nothing is open, and says what to do', () => {
    mockHook.mockReturnValue(build({ openIds: [], activeId: null }))
    renderAt()
    expect(screen.queryByRole('tablist')).toBeNull()
    expect(screen.queryByRole('tabpanel')).toBeNull()
    expect(screen.getByText('No file is open. Choose one from the list.')).toBeTruthy()
  })

  it('says the project has no files when it has none', () => {
    mockHook.mockReturnValue(
      build({ openIds: [], activeId: null, project: { id: 7, name: 'My page', kind: 'web', updated_at: '', files: [] } }),
    )
    renderAt()
    expect(screen.getByText('This project has no files. Add one to start.')).toBeTruthy()
  })

  it('gives the empty editor panel a visible focus style', () => {
    mockHook.mockReturnValue(build({ openIds: [], activeId: null }))
    renderAt()
    const panel = document.getElementById('editor-panel') as HTMLElement
    expect(panel.className).not.toContain('focus:outline-none')
    expect(panel.className).toContain('focus-visible:outline-focus')
  })

  it('moves focus to the panel when the last tab closes', async () => {
    const hook = build({ openIds: [1], activeId: 1 })
    mockHook.mockReturnValue(hook)
    const view = renderAt()
    await userEvent.click(screen.getByRole('button', { name: 'Close index.html' }))
    rerenderWith(view, { ...hook, openIds: [], activeId: null })
    expect(document.activeElement).toBe(document.getElementById('editor-panel'))
  })
})

describe('AI help and the review tab', () => {
  const REPLY = {
    id: 41,
    question: 'Make the heading red',
    say: 'Here is the change.',
    files: [
      { name: 'style.css', content: 'h1 { color: red }' },
      { name: 'about.html', content: '<h1>About</h1>' },
    ],
    status: 'answered',
    created_at: '',
  }
  const SECOND = { ...REPLY, id: 42, question: 'And a page', files: [{ name: 'about.html', content: '<h1>About</h1>' }] }

  type Listener = (e: { matches: boolean }) => void
  let wide: boolean
  let listeners: Listener[]
  beforeEach(() => {
    wide = true
    listeners = []
    window.matchMedia = vi.fn().mockImplementation((query: string) => ({
      get matches() {
        return wide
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

  const card = (name: string) => screen.getAllByRole('group', { name })[0]
  const review = (name: string) => userEvent.click(within(card(name)).getByRole('button', { name: 'Review' }))
  const extraTab = (name: string) => screen.getByRole('tab', { name: `Suggested: ${name}` })
  const reviewPane = (name: string) => screen.queryByRole('region', { name: `Review of ${name}` })

  it('puts the AI help panel in the files column on a wide screen, hidden but kept when the column folds', async () => {
    mockHook.mockReturnValue(build())
    renderAt()
    const panel = screen.getByRole('region', { name: 'AI help' })
    const column = panel.closest('[data-testid="files-column"]') as HTMLElement
    expect(column).toBeTruthy()
    expect(within(column).getByRole('region', { name: 'Files' })).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'AI' })).toBeNull()
    await userEvent.type(screen.getByLabelText('Ask about your project'), 'draft')
    await userEvent.click(screen.getByRole('button', { name: 'Files' }))
    expect(panel.closest('[hidden]')).toBeTruthy()
    expect(screen.queryByRole('region', { name: 'AI help' })).toBeNull()
    await userEvent.click(screen.getByRole('button', { name: 'Files' }))
    expect(panel.closest('[hidden]')).toBeNull()
    expect((screen.getByLabelText('Ask about your project') as HTMLTextAreaElement).value).toBe('draft')
    expect(screen.getAllByRole('region', { name: 'AI help', hidden: true })).toHaveLength(1)
  })

  it('keeps a typed draft when the screen crosses the breakpoint', async () => {
    mockHook.mockReturnValue(build())
    renderAt()
    await userEvent.type(screen.getByLabelText('Ask about your project'), 'draft')
    wide = false
    act(() => listeners.forEach((l) => l({ matches: false })))
    await userEvent.click(screen.getByRole('button', { name: 'AI' }))
    expect((screen.getByLabelText('Ask about your project') as HTMLTextAreaElement).value).toBe('draft')
    wide = true
    act(() => listeners.forEach((l) => l({ matches: true })))
    expect((screen.getByLabelText('Ask about your project') as HTMLTextAreaElement).value).toBe('draft')
  })

  it('Apply on a card while the review shows opens the file and keeps the review tab', async () => {
    chat.messages = [REPLY]
    const hook = build()
    mockHook.mockReturnValue(hook)
    renderAt()
    await review('about.html')
    await userEvent.click(within(card('style.css')).getByRole('button', { name: 'Apply' }))
    expect(hook.edit).toHaveBeenCalledWith(2, 'h1 { color: red }')
    expect(hook.open).toHaveBeenLastCalledWith(2)
    expect(reviewPane('about.html')).toBeNull()
    expect(extraTab('about.html').getAttribute('aria-selected')).toBe('false')
  })

  it('a refused Apply on a card leaves the review showing', async () => {
    chat.messages = [REPLY]
    mockHook.mockReturnValue(build({ addFile: vi.fn().mockResolvedValue('A project can have up to 20 files.') }))
    renderAt()
    await review('style.css')
    await userEvent.click(within(card('about.html')).getByRole('button', { name: 'Apply' }))
    expect(within(card('about.html')).getByRole('alert')).toBeTruthy()
    expect(reviewPane('style.css')).toBeTruthy()
    expect(extraTab('style.css').getAttribute('aria-selected')).toBe('true')
  })

  it('adding a file from the list or creating index.html hides the review', async () => {
    chat.messages = [REPLY]
    const hook = build({ project: { id: 7, name: 'My page', kind: 'web', updated_at: '', files: [file(2, 'style.css')] }, openIds: [2], activeId: 2 })
    mockHook.mockReturnValue(hook)
    renderAt()
    await review('style.css')
    await userEvent.click(screen.getByRole('button', { name: 'Create index.html' }))
    expect(hook.addFile).toHaveBeenCalledWith('index.html')
    expect(reviewPane('style.css')).toBeNull()
    await userEvent.click(extraTab('style.css'))
    expect(reviewPane('style.css')).toBeTruthy()
    await userEvent.click(screen.getByRole('button', { name: 'Add file' }))
    await userEvent.type(screen.getByLabelText('File name'), 'page.html{Enter}')
    expect(hook.addFile).toHaveBeenLastCalledWith('page.html')
    expect(reviewPane('style.css')).toBeNull()
    expect(extraTab('style.css')).toBeTruthy()
  })

  it('makes the files column wider when it is open', () => {
    mockHook.mockReturnValue(build())
    renderAt()
    const grid = screen.getByTestId('files-column').parentElement as HTMLElement
    expect(grid.className).toContain('md:grid-cols-[320px_minmax(0,1fr)_40%]')
  })

  it('gives AI help its own pane on a phone', async () => {
    wide = false
    mockHook.mockReturnValue(build())
    renderAt()
    const ai = screen.getByRole('button', { name: 'AI' })
    expect(screen.queryByRole('region', { name: 'AI help' })).toBeNull()
    await userEvent.click(ai)
    expect(ai.getAttribute('aria-pressed')).toBe('true')
    const panel = screen.getByRole('region', { name: 'AI help' })
    expect((panel.closest('[data-pane]') as HTMLElement).dataset.pane).toBe('ai')
    expect(screen.getAllByRole('region', { name: 'AI help', hidden: true })).toHaveLength(1)
    expect(screen.getByTestId('preview-slot').hidden).toBe(true)
  })

  it('Review adds a selected "Suggested" tab and shows the review, with the editors kept mounted', async () => {
    chat.messages = [REPLY]
    mockHook.mockReturnValue(build())
    renderAt()
    await review('style.css')
    const tab = extraTab('style.css')
    expect(tab.getAttribute('aria-selected')).toBe('true')
    expect(tab.tabIndex).toBe(0)
    for (const fileTab of screen.getAllByRole('tab').filter((t) => t !== tab)) {
      expect(fileTab.getAttribute('aria-selected')).toBe('false')
      expect(fileTab.tabIndex).toBe(-1)
    }
    expect(screen.getByRole('tabpanel').getAttribute('aria-labelledby')).toBe(tab.id)
    expect(reviewPane('style.css')).toBeTruthy()
    expect(screen.getByTestId('review-editor').textContent).toBe('h1 { color: red }')
    const editor = screen.getByLabelText('editor index.html', { selector: 'textarea' })
    expect(editor.closest('[hidden]')).toBeTruthy()
  })

  it('Close in the review removes the tab and gives focus back to the file tab', async () => {
    chat.messages = [REPLY]
    mockHook.mockReturnValue(build())
    renderAt()
    await review('style.css')
    await userEvent.click(within(reviewPane('style.css') as HTMLElement).getByRole('button', { name: 'Close' }))
    expect(screen.queryByRole('tab', { name: 'Suggested: style.css' })).toBeNull()
    expect(reviewPane('style.css')).toBeNull()
    expect(document.activeElement).toBe(screen.getByRole('tab', { name: 'index.html' }))
    expect(screen.getByLabelText('editor index.html', { selector: 'textarea' }).closest('[hidden]')).toBeNull()
  })

  it('the Close button after the tabs and Delete on the tab both close the review', async () => {
    chat.messages = [REPLY]
    const hook = build()
    mockHook.mockReturnValue(hook)
    renderAt()
    await review('style.css')
    await userEvent.click(screen.getByRole('button', { name: 'Close Suggested: style.css' }))
    expect(screen.queryByRole('tab', { name: 'Suggested: style.css' })).toBeNull()
    expect(hook.close).not.toHaveBeenCalled()
    await review('style.css')
    extraTab('style.css').focus()
    await userEvent.keyboard('{Delete}')
    expect(screen.queryByRole('tab', { name: 'Suggested: style.css' })).toBeNull()
    expect(hook.close).not.toHaveBeenCalled()
    expect(document.activeElement).toBe(screen.getByRole('tab', { name: 'index.html' }))
  })

  it('Apply in the review edits the file, removes the tab, and the card says Applied', async () => {
    chat.messages = [REPLY]
    const hook = build()
    mockHook.mockReturnValue(hook)
    renderAt()
    await review('style.css')
    await userEvent.click(within(reviewPane('style.css') as HTMLElement).getByRole('button', { name: 'Apply' }))
    expect(hook.edit).toHaveBeenCalledWith(2, 'h1 { color: red }')
    expect(hook.open).toHaveBeenCalledWith(2)
    expect(screen.queryByRole('tab', { name: 'Suggested: style.css' })).toBeNull()
    expect(within(card('style.css')).getByText('Applied')).toBeTruthy()
  })

  it('keeps the tab when Apply is refused, and the card shows why', async () => {
    chat.messages = [REPLY]
    const hook = build({ addFile: vi.fn().mockResolvedValue('A project can have up to 20 files.') })
    mockHook.mockReturnValue(hook)
    renderAt()
    await review('about.html')
    await userEvent.click(within(reviewPane('about.html') as HTMLElement).getByRole('button', { name: 'Apply' }))
    expect(hook.addFile).toHaveBeenCalledWith('about.html', '<h1>About</h1>')
    expect(extraTab('about.html').getAttribute('aria-selected')).toBe('true')
    expect(within(card('about.html')).getByRole('alert').textContent).toBe('A project can have up to 20 files.')
  })

  it('says a review already matching the file is in the project', async () => {
    chat.messages = [REPLY]
    const files = [file(1, 'index.html'), { ...file(2, 'style.css'), content: 'h1 { color: red }' }]
    mockHook.mockReturnValue(build({ project: { id: 7, name: 'My page', kind: 'web', updated_at: '', files } }))
    const view = renderAt()
    await review('about.html')
    // The learner makes about.html match the suggestion while the review is open.
    rerenderWith(view, build({
      project: { id: 7, name: 'My page', kind: 'web', updated_at: '', files: [...files, { ...file(4, 'About.html'), content: '<h1>About</h1>' }] },
    }))
    const pane = reviewPane('about.html') as HTMLElement
    expect(within(pane).queryByRole('button', { name: 'Apply' })).toBeNull()
    expect(within(pane).getByText('Already in your project')).toBeTruthy()
  })

  it('a second Review replaces the first', async () => {
    chat.messages = [REPLY, SECOND]
    mockHook.mockReturnValue(build())
    renderAt()
    await review('style.css')
    await userEvent.click(within(screen.getAllByRole('group', { name: 'about.html' })[1]).getByRole('button', { name: 'Review' }))
    expect(screen.queryByRole('tab', { name: 'Suggested: style.css' })).toBeNull()
    expect(extraTab('about.html')).toBeTruthy()
    expect(screen.getAllByRole('tab', { name: /^Suggested: / })).toHaveLength(1)
  })

  it('choosing a file hides the review but keeps its tab, and arrows reach the tab again', async () => {
    chat.messages = [REPLY]
    const hook = build()
    mockHook.mockReturnValue(hook)
    const view = renderAt()
    await review('style.css')
    await userEvent.click(screen.getByRole('tab', { name: 'style.css' }))
    expect(hook.open).toHaveBeenLastCalledWith(2)
    expect(reviewPane('style.css')).toBeNull()
    const tab = extraTab('style.css')
    expect(tab.getAttribute('aria-selected')).toBe('false')
    expect(tab.tabIndex).toBe(-1)
    // useProject would now make style.css active.
    rerenderWith(view, { ...hook, activeId: 2 })
    screen.getByRole('tab', { name: 'style.css' }).focus()
    await userEvent.keyboard('{ArrowRight}')
    expect(document.activeElement).toBe(extraTab('style.css'))
    expect(reviewPane('style.css')).toBeTruthy()
    await userEvent.keyboard('{ArrowRight}')
    expect(hook.open).toHaveBeenLastCalledWith(1)
    expect(reviewPane('style.css')).toBeNull()
    await userEvent.click(within(screen.getByRole('region', { name: 'Files' })).getByRole('button', { name: 'script.js' }))
    expect(hook.open).toHaveBeenLastCalledWith(3)
    expect(screen.getByRole('tab', { name: 'Suggested: style.css' })).toBeTruthy()
  })

  it('shows the review tab and panel when no file is open', async () => {
    chat.messages = [REPLY]
    mockHook.mockReturnValue(build({ openIds: [], activeId: null }))
    renderAt()
    await review('style.css')
    const tab = extraTab('style.css')
    expect(screen.getAllByRole('tab')).toEqual([tab])
    expect(screen.getByRole('tabpanel').getAttribute('aria-labelledby')).toBe(tab.id)
    expect(screen.queryByText('No file is open. Choose one from the list.')).toBeNull()
    await userEvent.click(screen.getByRole('button', { name: 'Close Suggested: style.css' }))
    expect(screen.queryByRole('tablist')).toBeNull()
    expect(document.activeElement).toBe(document.getElementById('editor-panel'))
  })

  it('never hands the suggested content to the preview', async () => {
    chat.messages = [REPLY]
    mockHook.mockReturnValue(build())
    renderAt()
    await review('about.html')
    expect(previewFiles.seen.length).toBeGreaterThan(0)
    for (const files of previewFiles.seen) expect(files).toBe(FILES)
  })

  it('Review pressed with the keyboard moves focus to the review tab', async () => {
    chat.messages = [REPLY]
    mockHook.mockReturnValue(build())
    renderAt()
    within(card('style.css')).getByRole('button', { name: 'Review' }).focus()
    await userEvent.keyboard('{Enter}')
    expect(document.activeElement).toBe(extraTab('style.css'))
    // A second Review, on another card, moves focus to the new review's tab.
    within(card('about.html')).getByRole('button', { name: 'Review' }).focus()
    await userEvent.keyboard(' ')
    expect(document.activeElement).toBe(extraTab('about.html'))
  })

  it('on a phone, Review moves to the Code pane and focuses the review tab', async () => {
    wide = false
    chat.messages = [REPLY]
    mockHook.mockReturnValue(build())
    renderAt()
    await userEvent.click(screen.getByRole('button', { name: 'AI' }))
    await review('style.css')
    expect(screen.getByRole('button', { name: 'Code' }).getAttribute('aria-pressed')).toBe('true')
    expect(document.activeElement).toBe(extraTab('style.css'))
    expect(reviewPane('style.css')).toBeTruthy()
  })

  it('on a phone, a refused Apply in the review goes to the AI pane, where the card says why', async () => {
    wide = false
    chat.messages = [REPLY]
    mockHook.mockReturnValue(build({ addFile: vi.fn().mockResolvedValue('A project can have up to 20 files.') }))
    renderAt()
    await userEvent.click(screen.getByRole('button', { name: 'AI' }))
    await review('about.html')
    await userEvent.click(within(reviewPane('about.html') as HTMLElement).getByRole('button', { name: 'Apply' }))
    expect(screen.getByRole('button', { name: 'AI' }).getAttribute('aria-pressed')).toBe('true')
    expect(document.activeElement).toBe(document.querySelector('[data-pane="ai"]'))
    expect(within(card('about.html')).getByRole('alert').textContent).toBe('A project can have up to 20 files.')
    expect(screen.getByRole('tab', { name: 'Suggested: about.html', hidden: true })).toBeTruthy()
  })

  it('drops the review when the page moves to another project', async () => {
    chat.messages = [REPLY]
    mockHook.mockImplementation((id: number) =>
      build({ project: { id, name: `Project ${id}`, kind: 'web', updated_at: '', files: FILES } }),
    )
    render(
      <MemoryRouter initialEntries={['/projects/7']}>
        <Routes>
          <Route path="/projects/:id" element={<><WorkspacePage /><GoTo8 /></>} />
        </Routes>
      </MemoryRouter>,
    )
    await review('style.css')
    expect(extraTab('style.css')).toBeTruthy()
    await userEvent.click(screen.getByRole('button', { name: 'Go to 8' }))
    expect(screen.getByRole('heading', { level: 1, name: 'Project 8' })).toBeTruthy()
    expect(screen.queryByRole('tab', { name: 'Suggested: style.css' })).toBeNull()
  })

  function rerenderWith(view: ReturnType<typeof renderAt>, hook: unknown) {
    mockHook.mockReturnValue(hook)
    view.rerender(
      <MemoryRouter initialEntries={['/projects/7']}>
        <Routes>
          <Route path="/projects/:id" element={<WorkspacePage />} />
        </Routes>
      </MemoryRouter>,
    )
  }
})

function GoTo8() {
  const navigate = useNavigate()
  return (
    <button type="button" onClick={() => navigate('/projects/8')}>
      Go to 8
    </button>
  )
}

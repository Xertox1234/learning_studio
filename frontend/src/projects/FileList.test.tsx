import { render, screen, cleanup, waitFor, within, fireEvent } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, it, expect, vi, afterEach } from 'vitest'
import FileList from './FileList'

const files = [
  { id: 1, name: 'index.html', content: '', updated_at: '' },
  { id: 2, name: 'style.css', content: '', updated_at: '' },
]

function setup(overrides: Partial<React.ComponentProps<typeof FileList>> = {}) {
  const props = {
    files,
    activeId: 1,
    expanded: true,
    onToggle: vi.fn(),
    onOpen: vi.fn(),
    onAdd: vi.fn().mockResolvedValue(null),
    onRename: vi.fn().mockResolvedValue(null),
    onRemove: vi.fn().mockResolvedValue(null),
    ...overrides,
  }
  render(<FileList {...props} />)
  return props
}

afterEach(cleanup)

describe('FileList', () => {
  it('lists the files and marks the active one', () => {
    setup()
    expect(screen.getByRole('button', { name: 'index.html' }).getAttribute('aria-current')).toBe('true')
    expect(screen.getByRole('button', { name: 'style.css' }).getAttribute('aria-current')).toBeNull()
  })

  it('opens a file when its button is clicked', async () => {
    const props = setup()
    await userEvent.click(screen.getByRole('button', { name: 'style.css' }))
    expect(props.onOpen).toHaveBeenCalledWith(2)
  })

  it('toggle reports aria-expanded', () => {
    setup({ expanded: false })
    expect(screen.getByRole('button', { name: 'Files' }).getAttribute('aria-expanded')).toBe('false')
  })

  it('adds a file with Enter and puts focus back on Add file', async () => {
    const props = setup()
    await userEvent.click(screen.getByRole('button', { name: 'Add file' }))
    await userEvent.type(screen.getByLabelText('File name'), 'app.js{Enter}')
    expect(props.onAdd).toHaveBeenCalledWith('app.js')
    await waitFor(() => expect(screen.queryByLabelText('File name')).toBeNull())
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Add file' }))
  })

  it('shows the server sentence and keeps the field open when adding is refused', async () => {
    setup({ onAdd: vi.fn().mockResolvedValue('A file with that name already exists.') })
    await userEvent.click(screen.getByRole('button', { name: 'Add file' }))
    await userEvent.type(screen.getByLabelText('File name'), 'style.css{Enter}')
    expect((await screen.findByRole('alert')).textContent).toBe('A file with that name already exists.')
    expect(screen.getByLabelText('File name')).toBeTruthy()
  })

  it('Escape cancels adding', async () => {
    const props = setup()
    await userEvent.click(screen.getByRole('button', { name: 'Add file' }))
    await userEvent.keyboard('{Escape}')
    expect(screen.queryByLabelText('File name')).toBeNull()
    expect(props.onAdd).not.toHaveBeenCalled()
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Add file' }))
  })

  it('ignores a second submit while one is in flight', async () => {
    let resolve: (v: string | null) => void = () => {}
    const onAdd = vi.fn().mockReturnValue(new Promise((r) => (resolve = r)))
    setup({ onAdd })
    await userEvent.click(screen.getByRole('button', { name: 'Add file' }))
    await userEvent.type(screen.getByLabelText('File name'), 'a.js{Enter}{Enter}')
    expect(onAdd).toHaveBeenCalledTimes(1)
    resolve(null)
    await waitFor(() => expect(screen.queryByLabelText('File name')).toBeNull())
  })

  it('renames in place and returns focus to the Rename button', async () => {
    const props = setup()
    await userEvent.click(screen.getByRole('button', { name: 'Rename style.css' }))
    const field = screen.getByRole('textbox', { name: 'Rename style.css' }) as HTMLInputElement
    expect(field.value).toBe('style.css')
    expect(field.className).toContain('border-edge-strong')
    await userEvent.clear(field)
    await userEvent.type(field, 'main.css{Enter}')
    expect(props.onRename).toHaveBeenCalledWith(2, 'main.css')
    await waitFor(() => expect(screen.queryByRole('textbox')).toBeNull())
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Rename style.css' }))
  })

  it('shows the server sentence when a rename is refused', async () => {
    setup({ onRename: vi.fn().mockResolvedValue('That file type is not allowed.') })
    await userEvent.click(screen.getByRole('button', { name: 'Rename style.css' }))
    await userEvent.type(screen.getByRole('textbox', { name: 'Rename style.css' }), 'x{Enter}')
    expect((await screen.findByRole('alert')).textContent).toBe('That file type is not allowed.')
    expect(screen.getByRole('textbox', { name: 'Rename style.css' })).toBeTruthy()
  })

  it('asks before deleting, moves focus into the dialog and does not delete on Cancel', async () => {
    const props = setup()
    await userEvent.click(screen.getByRole('button', { name: 'Delete style.css' }))
    const dialog = screen.getByRole('dialog', { name: 'Delete style.css?' })
    expect(props.onRemove).not.toHaveBeenCalled()
    expect(document.activeElement).toBe(within(dialog).getByRole('button', { name: 'Cancel' }))
    await userEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }))
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(props.onRemove).not.toHaveBeenCalled()
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Delete style.css' }))
  })

  it('deletes once on confirm, ignoring a second click, and puts focus on Add file', async () => {
    let resolve: (v: string | null) => void = () => {}
    const onRemove = vi.fn().mockReturnValue(new Promise((r) => (resolve = r)))
    setup({ onRemove })
    await userEvent.click(screen.getByRole('button', { name: 'Delete style.css' }))
    const confirm = within(screen.getByRole('dialog')).getByRole('button', { name: 'Delete' })
    await userEvent.click(confirm)
    expect(confirm.getAttribute('aria-disabled')).toBe('true')
    expect((confirm as HTMLButtonElement).disabled).toBe(false)
    expect(document.activeElement).toBe(confirm)
    await userEvent.click(confirm)
    expect(onRemove).toHaveBeenCalledTimes(1)
    expect(onRemove).toHaveBeenCalledWith(2)
    resolve(null)
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    // Focus moves in an effect, which can run just after the dialog has gone.
    await waitFor(() => expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Add file' })))
  })

  it('keeps the dialog open and shows the sentence when a delete is refused', async () => {
    setup({ onRemove: vi.fn().mockResolvedValue('Could not delete the file.') })
    await userEvent.click(screen.getByRole('button', { name: 'Delete style.css' }))
    await userEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Delete' }))
    expect((await screen.findByRole('alert')).textContent).toBe('Could not delete the file.')
    expect(screen.getByRole('dialog')).toBeTruthy()
  })

  it('keeps one name on the toggle whether open or closed', () => {
    setup({ expanded: true })
    expect(screen.getByRole('button', { name: 'Files' }).getAttribute('aria-expanded')).toBe('true')
  })

  it('Escape on a button inside the add form cancels it', async () => {
    setup()
    await userEvent.click(screen.getByRole('button', { name: 'Add file' }))
    screen.getByRole('button', { name: 'Save' }).focus()
    await userEvent.keyboard('{Escape}')
    expect(screen.queryByLabelText('File name')).toBeNull()
  })

  it('after a refusal focus returns to the field, which points at the error', async () => {
    setup({ onAdd: vi.fn().mockResolvedValue('A file with that name already exists.') })
    await userEvent.click(screen.getByRole('button', { name: 'Add file' }))
    const field = screen.getByLabelText('File name')
    await userEvent.type(field, 'style.css')
    await userEvent.click(screen.getByRole('button', { name: 'Save' }))
    const alert = await screen.findByRole('alert')
    expect(document.activeElement).toBe(field)
    expect(field.getAttribute('aria-invalid')).toBe('true')
    expect(field.getAttribute('aria-describedby')).toBe(alert.id)
  })

  it('submits once even if the form is submitted twice (the guard is not hollow)', async () => {
    let resolve: (v: string | null) => void = () => {}
    const onAdd = vi.fn().mockReturnValue(new Promise((r) => (resolve = r)))
    setup({ onAdd })
    await userEvent.click(screen.getByRole('button', { name: 'Add file' }))
    const field = screen.getByLabelText('File name')
    await userEvent.type(field, 'a.js')
    const form = field.closest('form') as HTMLFormElement
    fireEvent.submit(form)
    fireEvent.submit(form)
    expect(onAdd).toHaveBeenCalledTimes(1)
    resolve(null)
    await waitFor(() => expect(screen.queryByLabelText('File name')).toBeNull())
  })

  it('gives the file-row buttons a full-size touch target on small screens', () => {
    setup()
    for (const name of ['Rename style.css', 'Delete style.css']) {
      const cls = screen.getByRole('button', { name }).className
      expect(cls).toContain('min-h-11')
      expect(cls).toContain('md:min-h-0')
    }
  })
})

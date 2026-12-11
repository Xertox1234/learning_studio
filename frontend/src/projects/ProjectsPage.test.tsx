import { render, screen, cleanup, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import type { ProjectSummary } from './types'

vi.mock('./api')

const api = await import('./api')
const { default: ProjectsPage } = await import('./ProjectsPage')

const NOW = new Date('2026-12-08T12:00:00Z')
const ago = (ms: number) => new Date(NOW.getTime() - ms).toISOString()
const MIN = 60_000
const DAY = 24 * 60 * MIN

const summary = (id: number, name: string, updated_at: string): ProjectSummary => ({
  id,
  name,
  kind: 'web',
  updated_at,
})

const listed = (projects: ProjectSummary[]) =>
  vi.mocked(api.listProjects).mockResolvedValue({ ok: true, data: projects })

function renderPage() {
  return render(
    <MemoryRouter initialEntries={['/projects']}>
      <Routes>
        <Route path="/projects" element={<ProjectsPage />} />
        <Route path="/projects/:id" element={<p>workspace page</p>} />
      </Routes>
    </MemoryRouter>,
  )
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(NOW)
})

afterEach(() => {
  cleanup()
  vi.useRealTimers()
  vi.resetAllMocks()
})

describe('ProjectsPage', () => {
  it('lists projects newest first with a relative or dated changed label', async () => {
    listed([
      summary(1, 'Old site', ago(30 * DAY)),
      summary(2, 'Fresh site', ago(5 * MIN)),
      summary(3, 'Last week', ago(3 * DAY)),
    ])
    renderPage()

    const links = await screen.findAllByRole('link')
    expect(links.map((a) => a.textContent)).toEqual(['Fresh site', 'Last week', 'Old site'])
    expect(links[0].getAttribute('href')).toBe('/projects/2')
    expect(screen.getByText('Changed 5 minutes ago')).toBeTruthy()
    expect(screen.getByText('Changed 3 days ago')).toBeTruthy()
    expect(screen.getByText('Changed on 8 Nov 2026')).toBeTruthy()
  })

  it('announces loading politely', () => {
    vi.mocked(api.listProjects).mockReturnValue(new Promise(() => {}))
    renderPage()
    expect(screen.getByRole('status').textContent).toMatch(/loading/i)
  })

  it('creates a project and opens it', async () => {
    listed([])
    vi.mocked(api.createProject).mockResolvedValue({
      ok: true,
      data: { ...summary(7, 'Untitled project', ago(0)), files: [] },
    })
    renderPage()

    await userEvent.click(await screen.findByRole('button', { name: 'New project' }))

    expect(api.createProject).toHaveBeenCalledOnce()
    expect(await screen.findByText('workspace page')).toBeTruthy()
  })

  it('shows the server sentence on a 400 from create and keeps the list', async () => {
    listed([summary(1, 'Kept project', ago(MIN))])
    vi.mocked(api.createProject).mockResolvedValue({
      ok: false,
      status: 400,
      error: 'An account can hold 20 projects.',
    })
    renderPage()

    await userEvent.click(await screen.findByRole('button', { name: 'New project' }))

    expect((await screen.findByRole('alert')).textContent).toBe('An account can hold 20 projects.')
    expect(screen.getByRole('link', { name: 'Kept project' })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'New project' })).toBeTruthy()
  })

  it('renames in place: Enter saves', async () => {
    listed([summary(1, 'Old name', ago(MIN))])
    vi.mocked(api.renameProject).mockResolvedValue({
      ok: true,
      data: { ...summary(1, 'New name', ago(0)), files: [] },
    })
    renderPage()

    await userEvent.click(await screen.findByRole('button', { name: 'Rename Old name' }))
    const input = screen.getByLabelText('Project name')
    await userEvent.clear(input)
    await userEvent.type(input, 'New name{Enter}')

    expect(api.renameProject).toHaveBeenCalledWith(1, 'New name')
    expect(await screen.findByRole('link', { name: 'New name' })).toBeTruthy()
    expect(screen.queryByLabelText('Project name')).toBeNull()
  })

  it('renames in place: Escape cancels', async () => {
    listed([summary(1, 'Old name', ago(MIN))])
    renderPage()

    await userEvent.click(await screen.findByRole('button', { name: 'Rename Old name' }))
    await userEvent.type(screen.getByLabelText('Project name'), 'xyz{Escape}')

    expect(api.renameProject).not.toHaveBeenCalled()
    expect(screen.queryByLabelText('Project name')).toBeNull()
    expect(screen.getByRole('link', { name: 'Old name' })).toBeTruthy()
  })

  it('shows the server sentence when a rename gets a 400', async () => {
    listed([summary(1, 'Old name', ago(MIN))])
    vi.mocked(api.renameProject).mockResolvedValue({
      ok: false,
      status: 400,
      error: 'Name must be 80 characters or fewer.',
    })
    renderPage()

    await userEvent.click(await screen.findByRole('button', { name: 'Rename Old name' }))
    await userEvent.type(screen.getByLabelText('Project name'), 'x{Enter}')

    expect((await screen.findByRole('alert')).textContent).toBe('Name must be 80 characters or fewer.')
    expect(screen.getByLabelText('Project name')).toBeTruthy()
  })

  it('ties the rename refusal to the field and puts focus back in it', async () => {
    listed([summary(1, 'Old name', ago(MIN))])
    vi.mocked(api.renameProject).mockResolvedValue({ ok: false, status: 400, error: 'Too long.' })
    renderPage()

    await userEvent.click(await screen.findByRole('button', { name: 'Rename Old name' }))
    const input = screen.getByLabelText('Project name')
    expect(input.className).toContain('border-edge-strong')
    await userEvent.type(input, 'x')
    await userEvent.click(screen.getByRole('button', { name: 'Save' }))
    const alert = await screen.findByRole('alert')
    expect(input.getAttribute('aria-invalid')).toBe('true')
    expect(input.getAttribute('aria-describedby')).toBe(alert.id)
    expect(document.activeElement).toBe(input)
  })

  it('asks before deleting, then removes the row', async () => {
    listed([summary(1, 'Doomed', ago(MIN)), summary(2, 'Safe', ago(2 * MIN))])
    vi.mocked(api.deleteProject).mockResolvedValue({ ok: true, data: undefined })
    renderPage()

    const trigger = await screen.findByRole('button', { name: 'Delete Doomed' })
    await userEvent.click(trigger)

    const dialog = screen.getByRole('dialog')
    expect(dialog.getAttribute('aria-modal')).toBe('true')
    expect(within(dialog).getByText('Delete this project and its files?')).toBeTruthy()
    const described = document.getElementById(dialog.getAttribute('aria-describedby') as string)
    expect(described?.textContent).toBe('Doomed')
    expect(api.deleteProject).not.toHaveBeenCalled()
    expect(dialog.contains(document.activeElement)).toBe(true)

    await userEvent.click(within(dialog).getByRole('button', { name: 'Delete' }))

    expect(api.deleteProject).toHaveBeenCalledWith(1)
    await waitFor(() => expect(screen.queryByRole('link', { name: 'Doomed' })).toBeNull())
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(screen.getByRole('link', { name: 'Safe' })).toBeTruthy()
  })

  it('closes the delete dialog with Cancel and Escape and returns focus to the button', async () => {
    listed([summary(1, 'Keeper', ago(MIN))])
    renderPage()

    const trigger = await screen.findByRole('button', { name: 'Delete Keeper' })
    await userEvent.click(trigger)
    await userEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Cancel' }))
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(document.activeElement).toBe(trigger)

    await userEvent.click(trigger)
    await userEvent.keyboard('{Escape}')
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(document.activeElement).toBe(trigger)
    expect(api.deleteProject).not.toHaveBeenCalled()
  })

  it('puts focus back on the Rename button after Enter and after Escape', async () => {
    listed([summary(1, 'Old name', ago(MIN))])
    vi.mocked(api.renameProject).mockResolvedValue({
      ok: true,
      data: { ...summary(1, 'New name', ago(0)), files: [] },
    })
    renderPage()

    await userEvent.click(await screen.findByRole('button', { name: 'Rename Old name' }))
    await userEvent.type(screen.getByLabelText('Project name'), '{Escape}')
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Rename Old name' }))

    await userEvent.click(screen.getByRole('button', { name: 'Rename Old name' }))
    const input = screen.getByLabelText('Project name')
    await userEvent.clear(input)
    await userEvent.type(input, 'New name{Enter}')
    const renamed = await screen.findByRole('button', { name: 'Rename New name' })
    expect(document.activeElement).toBe(renamed)
  })

  it('sends a rename once when submitted twice quickly', async () => {
    listed([summary(1, 'Old name', ago(MIN))])
    let finish: (v: Awaited<ReturnType<typeof api.renameProject>>) => void = () => {}
    vi.mocked(api.renameProject).mockReturnValue(new Promise((resolve) => (finish = resolve)))
    renderPage()

    await userEvent.click(await screen.findByRole('button', { name: 'Rename Old name' }))
    const input = screen.getByLabelText('Project name')
    await userEvent.clear(input)
    await userEvent.type(input, 'New name{Enter}{Enter}')
    expect((screen.getByRole('button', { name: 'Save' }) as HTMLButtonElement).disabled).toBe(true)
    expect(api.renameProject).toHaveBeenCalledTimes(1)

    finish({ ok: true, data: { ...summary(1, 'New name', ago(0)), files: [] } })
    expect(await screen.findByRole('link', { name: 'New name' })).toBeTruthy()
  })

  it('skips the request when the name is unchanged, and clears the error on typing', async () => {
    listed([summary(1, 'Same', ago(MIN))])
    vi.mocked(api.renameProject).mockResolvedValue({ ok: false, status: 400, error: 'Too long.' })
    renderPage()

    await userEvent.click(await screen.findByRole('button', { name: 'Rename Same' }))
    await userEvent.type(screen.getByLabelText('Project name'), '{Enter}')
    expect(api.renameProject).not.toHaveBeenCalled()
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Rename Same' }))

    await userEvent.click(screen.getByRole('button', { name: 'Rename Same' }))
    await userEvent.type(screen.getByLabelText('Project name'), 'x{Enter}')
    expect(await screen.findByRole('alert')).toBeTruthy()
    await userEvent.type(screen.getByLabelText('Project name'), 'y')
    expect(screen.queryByRole('alert')).toBeNull()
  })

  it('keeps the row and shows the sentence when a delete is refused', async () => {
    listed([summary(1, 'Stuck', ago(MIN))])
    vi.mocked(api.deleteProject).mockResolvedValue({ ok: false, status: 500, error: 'Something went wrong. Try again.' })
    renderPage()

    await userEvent.click(await screen.findByRole('button', { name: 'Delete Stuck' }))
    await userEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Delete' }))

    expect((await screen.findByRole('alert')).textContent).toBe('Something went wrong. Try again.')
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(screen.getByRole('link', { name: 'Stuck' })).toBeTruthy()
  })

  it('moves focus to the heading after a successful delete', async () => {
    listed([summary(1, 'Gone', ago(MIN))])
    vi.mocked(api.deleteProject).mockResolvedValue({ ok: true, data: undefined })
    renderPage()

    await userEvent.click(await screen.findByRole('button', { name: 'Delete Gone' }))
    await userEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Delete' }))

    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    const heading = screen.getByRole('heading', { name: 'My projects' })
    expect(document.activeElement).toBe(heading)
    expect(heading.className).not.toContain('focus:outline-none')
    expect(heading.className).toContain('focus-visible:outline-focus')
  })

  it('ignores Escape while a delete is in flight', async () => {
    listed([summary(1, 'Slow', ago(MIN))])
    let finish: (v: Awaited<ReturnType<typeof api.deleteProject>>) => void = () => {}
    vi.mocked(api.deleteProject).mockReturnValue(new Promise((resolve) => (finish = resolve)))
    renderPage()

    await userEvent.click(await screen.findByRole('button', { name: 'Delete Slow' }))
    const confirm = within(screen.getByRole('dialog')).getByRole('button', { name: 'Delete' })
    await userEvent.click(confirm)
    expect(confirm.getAttribute('aria-disabled')).toBe('true')
    expect((confirm as HTMLButtonElement).disabled).toBe(false)
    expect(document.activeElement).toBe(confirm)
    await userEvent.click(confirm)
    expect(api.deleteProject).toHaveBeenCalledTimes(1)
    await userEvent.keyboard('{Escape}')
    expect(screen.getByRole('dialog')).toBeTruthy()

    finish({ ok: true, data: undefined })
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
  })

  it('shows the empty state', async () => {
    listed([])
    renderPage()
    expect(await screen.findByText('You have no projects yet.')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'New project' })).toBeTruthy()
  })

  it('offers a retry when the list fails to load', async () => {
    vi.mocked(api.listProjects)
      .mockResolvedValueOnce({ ok: false, status: 0, error: 'Could not reach the server.' })
      .mockResolvedValueOnce({ ok: true, data: [summary(1, 'Back again', ago(MIN))] })
    renderPage()

    expect((await screen.findByRole('alert')).textContent).toContain('Could not reach the server.')
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }))
    expect(document.activeElement).toBe(screen.getByRole('heading', { name: 'My projects' }))

    expect(await screen.findByRole('link', { name: 'Back again' })).toBeTruthy()
    expect(screen.queryByRole('alert')).toBeNull()
  })

  it('names the browser tab and restores the old title', async () => {
    document.title = 'Before'
    listed([])
    const view = renderPage()
    await screen.findByText('You have no projects yet.')
    expect(document.title).toBe('My projects | Learning Studio')
    view.unmount()
    expect(document.title).toBe('Before')
  })

  it('has exactly one bg-go element', async () => {
    listed([summary(1, 'A', ago(MIN)), summary(2, 'B', ago(2 * MIN))])
    const { container } = renderPage()
    await screen.findByRole('link', { name: 'A' })
    expect(container.querySelectorAll('.bg-go')).toHaveLength(1)
  })
})

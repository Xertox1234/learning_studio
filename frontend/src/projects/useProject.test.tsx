import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, renderHook } from '@testing-library/react'
import * as api from './api'
import type { Project } from './types'
import { KEEPALIVE_MAX_BYTES, SAVE_DELAY_MS, useProject } from './useProject'

vi.mock('./api')
const m = vi.mocked(api)

const file = (id: number, name: string, content = '') => ({ id, name, content, updated_at: 't' })
const project = (files = [file(1, 'style.css'), file(2, 'index.html'), file(3, 'app.js')]): Project => ({
  id: 9,
  name: 'Mine',
  kind: 'web',
  updated_at: 't',
  files,
})
const ok = <T,>(data: T) => ({ ok: true as const, data })
const fail = (error: string, status = 400) => ({ ok: false as const, status, error })

async function load(p: Project = project()) {
  m.getProject.mockResolvedValue(ok(p))
  const hook = renderHook(() => useProject(9))
  await act(async () => {})
  return hook
}

const content = (hook: Awaited<ReturnType<typeof load>>, id: number) =>
  hook.result.current.project?.files.find((f) => f.id === id)?.content

beforeEach(() => {
  vi.useFakeTimers()
  m.updateFile.mockReset().mockImplementation(async (_p, id, patch) => ok(file(id, 'x', patch.content)))
})
afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
})

describe('useProject loading and tabs', () => {
  it('opens index.html first, or the first file when there is none', async () => {
    const a = await load()
    expect(a.result.current.status).toBe('ready')
    expect(a.result.current.openIds).toEqual([2])
    expect(a.result.current.activeId).toBe(2)
    const b = await load(project([file(5, 'a.css'), file(6, 'b.js')]))
    expect(b.result.current.activeId).toBe(5)
  })

  it('answers missing for a 404 and error for other failures', async () => {
    m.getProject.mockResolvedValueOnce(fail('nope', 404))
    const a = renderHook(() => useProject(9))
    await act(async () => {})
    expect(a.result.current.status).toBe('missing')
    m.getProject.mockResolvedValueOnce(fail('boom', 500))
    const b = renderHook(() => useProject(9))
    await act(async () => {})
    expect(b.result.current.status).toBe('error')
  })

  it('closing the active tab activates a neighbour', async () => {
    const h = await load()
    act(() => h.result.current.open(1))
    act(() => h.result.current.open(3))
    expect(h.result.current.openIds).toEqual([2, 1, 3])
    act(() => h.result.current.close(3))
    expect(h.result.current.activeId).toBe(1)
    act(() => h.result.current.close(2))
    expect(h.result.current.openIds).toEqual([1])
    expect(h.result.current.activeId).toBe(1)
    act(() => h.result.current.close(1))
    expect(h.result.current.activeId).toBeNull()
  })

  it('removing a file closes its tab and cancels its pending save', async () => {
    const h = await load()
    m.deleteFile.mockResolvedValue(ok(undefined))
    act(() => h.result.current.edit(2, 'x'))
    let result: string | null = 'unset'
    await act(async () => {
      result = await h.result.current.removeFile(2)
    })
    expect(result).toBeNull()
    expect(h.result.current.openIds).toEqual([])
    expect(h.result.current.project?.files.map((f) => f.id)).toEqual([1, 3])
    await act(async () => {
      vi.advanceTimersByTime(SAVE_DELAY_MS * 2)
    })
    expect(m.updateFile).not.toHaveBeenCalled()
    expect(h.result.current.save.state).toBe('saved')
  })

  it('keeps the file and returns the sentence when a remove is refused', async () => {
    const h = await load()
    m.deleteFile.mockResolvedValue(fail('no'))
    act(() => h.result.current.edit(2, 'x'))
    let result: string | null = null
    await act(async () => {
      result = await h.result.current.removeFile(2)
    })
    expect(result).toBe('no')
    expect(h.result.current.project?.files.some((f) => f.id === 2)).toBe(true)
    await act(async () => {
      vi.advanceTimersByTime(SAVE_DELAY_MS)
    })
    expect(m.updateFile).toHaveBeenCalledTimes(1)
  })

  it('adds, renames files and renames the project from the server answer', async () => {
    const h = await load()
    m.createFile.mockResolvedValueOnce(ok(file(7, 'new.js')))
    let r: string | null = 'x'
    await act(async () => {
      r = await h.result.current.addFile('new.js')
    })
    expect(r).toBeNull()
    expect(h.result.current.activeId).toBe(7)
    m.createFile.mockResolvedValueOnce(fail('taken'))
    await act(async () => {
      r = await h.result.current.addFile('new.js')
    })
    expect(r).toBe('taken')
    m.updateFile.mockResolvedValueOnce(ok(file(7, 'renamed.js', 'STALE')))
    await act(async () => {
      r = await h.result.current.renameFile(7, 'renamed.js')
    })
    expect(h.result.current.project?.files.find((f) => f.id === 7)).toMatchObject({ name: 'renamed.js', content: '' })
    m.renameProject.mockResolvedValueOnce(ok({ ...project(), name: 'Other' }))
    await act(async () => {
      r = await h.result.current.rename('Other')
    })
    expect(r).toBeNull()
    expect(h.result.current.project?.name).toBe('Other')
  })
})

describe('useProject autosave', () => {
  it('shows an edit at once and saves the latest content once after the delay', async () => {
    const h = await load()
    act(() => h.result.current.edit(2, 'a'))
    act(() => {
      vi.advanceTimersByTime(SAVE_DELAY_MS - 1)
    })
    act(() => h.result.current.edit(2, 'ab'))
    expect(content(h, 2)).toBe('ab')
    expect(h.result.current.save.state).toBe('saving')
    act(() => {
      vi.advanceTimersByTime(SAVE_DELAY_MS - 1)
    })
    expect(m.updateFile).not.toHaveBeenCalled()
    await act(async () => {
      vi.advanceTimersByTime(1)
    })
    expect(m.updateFile).toHaveBeenCalledTimes(1)
    expect(m.updateFile).toHaveBeenCalledWith(9, 2, { content: 'ab' }, undefined)
    expect(h.result.current.save.state).toBe('saved')
  })

  it('saves edits to two files made inside the delay', async () => {
    const h = await load()
    act(() => h.result.current.edit(1, 'css'))
    act(() => h.result.current.edit(3, 'js'))
    await act(async () => {
      vi.advanceTimersByTime(SAVE_DELAY_MS)
    })
    expect(m.updateFile).toHaveBeenCalledTimes(2)
    expect(m.updateFile).toHaveBeenCalledWith(9, 1, { content: 'css' }, undefined)
    expect(m.updateFile).toHaveBeenCalledWith(9, 3, { content: 'js' }, undefined)
  })

  it('keeps the text on a failed save and retry sends the current content', async () => {
    const h = await load()
    m.updateFile.mockResolvedValueOnce(fail('Too big.'))
    act(() => h.result.current.edit(2, 'one'))
    await act(async () => {
      vi.advanceTimersByTime(SAVE_DELAY_MS)
    })
    expect(h.result.current.save).toEqual({ state: 'failed', error: 'Too big.' })
    act(() => h.result.current.edit(2, 'two'))
    expect(content(h, 2)).toBe('two')
    await act(async () => {
      h.result.current.retry()
    })
    expect(m.updateFile).toHaveBeenLastCalledWith(9, 2, { content: 'two' }, undefined)
    expect(m.updateFile).toHaveBeenCalledTimes(2)
    expect(h.result.current.save.state).toBe('saved')
  })

  it('a late answer to an older save does not mark the file saved', async () => {
    const h = await load()
    let first!: (v: Awaited<ReturnType<typeof api.updateFile>>) => void
    m.updateFile.mockImplementationOnce(() => new Promise((res) => (first = res)))
    act(() => h.result.current.edit(2, 'one'))
    await act(async () => {
      vi.advanceTimersByTime(SAVE_DELAY_MS)
    })
    act(() => h.result.current.edit(2, 'two'))
    await act(async () => {
      first(ok(file(2, 'index.html', 'one')))
    })
    expect(content(h, 2)).toBe('two')
    expect(h.result.current.save.state).toBe('saving')
    await act(async () => {
      vi.advanceTimersByTime(SAVE_DELAY_MS)
    })
    expect(m.updateFile).toHaveBeenLastCalledWith(9, 2, { content: 'two' }, undefined)
    expect(h.result.current.save.state).toBe('saved')
  })

  it('a late failure of an older save does not mark a newer edit failed', async () => {
    const h = await load()
    let first!: (v: Awaited<ReturnType<typeof api.updateFile>>) => void
    m.updateFile.mockImplementationOnce(() => new Promise((res) => (first = res)))
    act(() => h.result.current.edit(2, 'one'))
    await act(async () => {
      vi.advanceTimersByTime(SAVE_DELAY_MS)
    })
    act(() => h.result.current.edit(2, 'two'))
    await act(async () => {
      first(fail('old'))
    })
    expect(h.result.current.save.state).toBe('saving')
  })

  it('flush sends pending saves at once and resolves without waiting for the answers', async () => {
    const h = await load()
    m.updateFile.mockImplementation(() => new Promise(() => {}))
    act(() => h.result.current.edit(1, 'a'))
    act(() => h.result.current.edit(2, 'b'))
    let done = false
    await act(async () => {
      await h.result.current.flush().then(() => (done = true))
    })
    expect(done).toBe(true)
    expect(m.updateFile).toHaveBeenCalledTimes(2)
    act(() => {
      vi.advanceTimersByTime(SAVE_DELAY_MS * 2)
    })
    expect(m.updateFile).toHaveBeenCalledTimes(2)
  })

  it('flush sends synchronously, before it returns', async () => {
    const h = await load()
    act(() => h.result.current.edit(1, 'a'))
    void h.result.current.flush()
    expect(m.updateFile).toHaveBeenCalledTimes(1)
  })

  it('sends a pending save when the page is hidden, with keepalive only for a small body', async () => {
    const h = await load()
    act(() => h.result.current.edit(1, 'small'))
    vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden')
    await act(async () => {
      document.dispatchEvent(new Event('visibilitychange'))
    })
    expect(m.updateFile).toHaveBeenLastCalledWith(9, 1, { content: 'small' }, { keepalive: true })

    const big = 'é'.repeat(KEEPALIVE_MAX_BYTES / 2)
    act(() => h.result.current.edit(2, big))
    await act(async () => {
      document.dispatchEvent(new Event('visibilitychange'))
    })
    const opts = m.updateFile.mock.calls[1][3]
    expect(opts?.keepalive).toBeFalsy()
  })

  it('does nothing on visibilitychange to visible', async () => {
    const h = await load()
    act(() => h.result.current.edit(1, 'a'))
    vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('visible')
    document.dispatchEvent(new Event('visibilitychange'))
    expect(m.updateFile).not.toHaveBeenCalled()
  })

  it('prevents beforeunload only while something is unsaved', async () => {
    const h = await load()
    const fire = () => {
      const e = new Event('beforeunload', { cancelable: true })
      window.dispatchEvent(e)
      return e.defaultPrevented
    }
    expect(fire()).toBe(false)
    act(() => h.result.current.edit(1, 'a'))
    expect(fire()).toBe(true)
    await act(async () => {
      vi.advanceTimersByTime(SAVE_DELAY_MS)
    })
    expect(fire()).toBe(false)
  })

  it('sends a pending save when the page unmounts', async () => {
    const h = await load()
    act(() => h.result.current.edit(1, 'a'))
    h.unmount()
    expect(m.updateFile).toHaveBeenCalledWith(9, 1, { content: 'a' }, undefined)
    vi.advanceTimersByTime(SAVE_DELAY_MS * 2)
    expect(m.updateFile).toHaveBeenCalledTimes(1)
  })
})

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
  vi.resetAllMocks()
  m.updateFile.mockImplementation(async (_p, id, patch) => ok(file(id, 'x', patch.content)))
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

type Answer = Awaited<ReturnType<typeof api.updateFile>>
// Makes every updateFile call hang until the test answers it.
function hangSaves() {
  const answers: Array<(v: Answer) => void> = []
  m.updateFile.mockImplementation(() => new Promise<Answer>((res) => answers.push(res)))
  return answers
}

describe('useProject one save per file at a time', () => {
  it('queues a flush behind an unanswered save, then sends the newest content once', async () => {
    const h = await load()
    const answers = hangSaves()
    act(() => h.result.current.edit(2, 'a'))
    await act(async () => {
      vi.advanceTimersByTime(SAVE_DELAY_MS)
    })
    act(() => h.result.current.edit(2, 'ab'))
    await act(async () => {
      await h.result.current.flush()
    })
    expect(m.updateFile).toHaveBeenCalledTimes(1)
    await act(async () => {
      answers[0](ok(file(2, 'index.html', 'a')))
    })
    expect(m.updateFile).toHaveBeenCalledTimes(2)
    expect(m.updateFile).toHaveBeenLastCalledWith(9, 2, { content: 'ab' }, undefined)
    expect(h.result.current.save.state).toBe('saving')
    await act(async () => {
      answers[1](ok(file(2, 'index.html', 'ab')))
    })
    expect(h.result.current.save.state).toBe('saved')
    expect(m.updateFile).toHaveBeenCalledTimes(2)
  })

  it('still sends the queued content when the first save fails', async () => {
    const h = await load()
    const answers = hangSaves()
    act(() => h.result.current.edit(2, 'a'))
    await act(async () => {
      vi.advanceTimersByTime(SAVE_DELAY_MS)
    })
    act(() => h.result.current.edit(2, 'ab'))
    await act(async () => {
      await h.result.current.flush()
    })
    expect(m.updateFile).toHaveBeenCalledTimes(1)
    await act(async () => {
      answers[0](fail('Too big.'))
    })
    expect(m.updateFile).toHaveBeenCalledTimes(2)
    expect(m.updateFile).toHaveBeenLastCalledWith(9, 2, { content: 'ab' }, undefined)
    expect(h.result.current.save.state).toBe('saving')
  })

  it('a timer that fires during an unanswered save waits for the answer, and retry queues too', async () => {
    const h = await load()
    const answers = hangSaves()
    act(() => h.result.current.edit(2, 'a'))
    await act(async () => {
      vi.advanceTimersByTime(SAVE_DELAY_MS)
    })
    act(() => h.result.current.edit(2, 'ab'))
    await act(async () => {
      vi.advanceTimersByTime(SAVE_DELAY_MS)
    })
    act(() => h.result.current.retry())
    expect(m.updateFile).toHaveBeenCalledTimes(1)
    await act(async () => {
      answers[0](ok(file(2, 'index.html', 'a')))
    })
    expect(m.updateFile).toHaveBeenCalledTimes(2)
  })

  it('a hidden page sends at once even with a save in flight', async () => {
    const h = await load()
    hangSaves()
    act(() => h.result.current.edit(2, 'a'))
    await act(async () => {
      vi.advanceTimersByTime(SAVE_DELAY_MS)
    })
    act(() => h.result.current.edit(2, 'ab'))
    vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden')
    await act(async () => {
      document.dispatchEvent(new Event('visibilitychange'))
    })
    expect(m.updateFile).toHaveBeenCalledTimes(2)
    expect(m.updateFile).toHaveBeenLastCalledWith(9, 2, { content: 'ab' }, { keepalive: true })
  })

  it('an urgent save that overlaps another is not trusted: the latest goes once more after both answer', async () => {
    const h = await load()
    const answers = hangSaves()
    act(() => h.result.current.edit(2, 'a'))
    await act(async () => {
      vi.advanceTimersByTime(SAVE_DELAY_MS)
    })
    act(() => h.result.current.edit(2, 'ab'))
    vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden')
    await act(async () => {
      document.dispatchEvent(new Event('visibilitychange'))
    })
    expect(m.updateFile).toHaveBeenCalledTimes(2)
    await act(async () => {
      answers[1](ok(file(2, 'index.html', 'ab')))
    })
    expect(h.result.current.save.state).toBe('saving')
    expect(m.updateFile).toHaveBeenCalledTimes(2)
    await act(async () => {
      answers[0](ok(file(2, 'index.html', 'a')))
    })
    expect(m.updateFile).toHaveBeenCalledTimes(3)
    expect(m.updateFile).toHaveBeenLastCalledWith(9, 2, { content: 'ab' }, undefined)
    expect(h.result.current.save.state).toBe('saving')
    await act(async () => {
      answers[2](ok(file(2, 'index.html', 'ab')))
    })
    expect(h.result.current.save.state).toBe('saved')
    expect(m.updateFile).toHaveBeenCalledTimes(3)
  })

  it('the same holds when the older save fails, or the newer one', async () => {
    for (const failing of [0, 1]) {
      vi.resetAllMocks()
      const h = await load()
      const answers = hangSaves()
      act(() => h.result.current.edit(2, 'a'))
      await act(async () => {
        vi.advanceTimersByTime(SAVE_DELAY_MS)
      })
      act(() => h.result.current.edit(2, 'ab'))
      vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden')
      await act(async () => {
        document.dispatchEvent(new Event('visibilitychange'))
      })
      await act(async () => {
        answers[1](failing === 1 ? fail('B failed') : ok(file(2, 'index.html', 'ab')))
      })
      expect(h.result.current.save.state).toBe('saving')
      await act(async () => {
        answers[0](failing === 0 ? fail('A failed') : ok(file(2, 'index.html', 'a')))
      })
      expect(m.updateFile).toHaveBeenCalledTimes(3)
      expect(m.updateFile).toHaveBeenLastCalledWith(9, 2, { content: 'ab' }, undefined)
      expect(h.result.current.save.state).toBe('saving')
      await act(async () => {
        answers[2](ok(file(2, 'index.html', 'ab')))
      })
      expect(h.result.current.save.state).toBe('saved')
      h.unmount()
    }
  })

  it('after an urgent overlap a timer edit sends nothing more until both are answered', async () => {
    const h = await load()
    const answers = hangSaves()
    act(() => h.result.current.edit(2, 'a'))
    await act(async () => {
      vi.advanceTimersByTime(SAVE_DELAY_MS)
    })
    act(() => h.result.current.edit(2, 'ab'))
    vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden')
    await act(async () => {
      document.dispatchEvent(new Event('visibilitychange'))
    })
    act(() => h.result.current.edit(2, 'abc'))
    await act(async () => {
      vi.advanceTimersByTime(SAVE_DELAY_MS)
    })
    expect(m.updateFile).toHaveBeenCalledTimes(2)
    await act(async () => {
      answers[1](ok(file(2, 'index.html', 'ab')))
    })
    act(() => h.result.current.edit(2, 'abcd'))
    await act(async () => {
      vi.advanceTimersByTime(SAVE_DELAY_MS)
    })
    expect(m.updateFile).toHaveBeenCalledTimes(2)
    await act(async () => {
      answers[0](ok(file(2, 'index.html', 'a')))
    })
    expect(m.updateFile).toHaveBeenCalledTimes(3)
    expect(m.updateFile).toHaveBeenLastCalledWith(9, 2, { content: 'abcd' }, undefined)
    await act(async () => {
      answers[2](ok(file(2, 'index.html', 'abcd')))
    })
    expect(h.result.current.save.state).toBe('saved')
  })

  it('a file removed while its save is in flight ends in saved, not stuck saving', async () => {
    const h = await load()
    const answers = hangSaves()
    m.deleteFile.mockResolvedValue(ok(undefined))
    act(() => h.result.current.edit(2, 'a'))
    await act(async () => {
      vi.advanceTimersByTime(SAVE_DELAY_MS)
    })
    await act(async () => {
      await h.result.current.removeFile(2)
    })
    expect(h.result.current.save.state).toBe('saving')
    await act(async () => {
      answers[0](fail('gone', 404))
    })
    expect(h.result.current.save.state).toBe('saved')
    expect(m.updateFile).toHaveBeenCalledTimes(1)
  })

  it('unmount sends at once even with a save in flight', async () => {
    const h = await load()
    hangSaves()
    act(() => h.result.current.edit(2, 'a'))
    await act(async () => {
      vi.advanceTimersByTime(SAVE_DELAY_MS)
    })
    act(() => h.result.current.edit(2, 'ab'))
    h.unmount()
    expect(m.updateFile).toHaveBeenCalledTimes(2)
  })
})

describe('useProject edge cases', () => {
  it('ignores an edit to a file that is not in the project', async () => {
    const h = await load()
    act(() => h.result.current.edit(999, 'x'))
    expect(h.result.current.save.state).toBe('saved')
    await act(async () => {
      vi.advanceTimersByTime(SAVE_DELAY_MS)
    })
    expect(m.updateFile).not.toHaveBeenCalled()
  })

  it('sends a pending save to the old project when id changes, and ignores its answer', async () => {
    m.getProject.mockImplementation(async (pid) => ok({ ...project(), id: pid }))
    const h = renderHook(({ id }) => useProject(id), { initialProps: { id: 9 } })
    await act(async () => {})
    const answers = hangSaves()
    act(() => h.result.current.edit(2, 'old'))
    h.rerender({ id: 10 })
    expect(m.updateFile).toHaveBeenCalledWith(9, 2, { content: 'old' }, undefined)
    await act(async () => {})
    expect(h.result.current.project?.id).toBe(10)
    act(() => h.result.current.edit(2, 'new'))
    await act(async () => {
      answers[0](fail('old failed'))
    })
    expect(h.result.current.save.state).toBe('saving')
    expect(h.result.current.project?.files.find((f) => f.id === 2)?.content).toBe('new')
  })

  it('an overlap in the old project is still settled there after the id changes', async () => {
    m.getProject.mockImplementation(async (pid) => ok({ ...project(), id: pid }))
    const h = renderHook(({ id }) => useProject(id), { initialProps: { id: 9 } })
    await act(async () => {})
    const answers = hangSaves()
    act(() => h.result.current.edit(2, 'a'))
    await act(async () => {
      vi.advanceTimersByTime(SAVE_DELAY_MS)
    })
    act(() => h.result.current.edit(2, 'ab'))
    h.rerender({ id: 10 })
    expect(m.updateFile).toHaveBeenCalledTimes(2)
    await act(async () => {})
    await act(async () => {
      answers[1](ok(file(2, 'index.html', 'ab')))
      answers[0](ok(file(2, 'index.html', 'a')))
    })
    expect(m.updateFile).toHaveBeenCalledTimes(3)
    expect(m.updateFile).toHaveBeenLastCalledWith(9, 2, { content: 'ab' }, undefined)
    expect(h.result.current.save.state).toBe('saved')
  })

  it('ignores the answer of addFile, renameFile and rename once the project has changed', async () => {
    m.getProject.mockImplementation(async (pid) => ok({ ...project(), id: pid }))
    const h = renderHook(({ id }) => useProject(id), { initialProps: { id: 9 } })
    await act(async () => {})
    const slow = <T,>() => {
      let done!: (v: T) => void
      const promise = new Promise<T>((res) => (done = res))
      return { promise, done }
    }
    const created = slow<Awaited<ReturnType<typeof api.createFile>>>()
    const renamed = slow<Awaited<ReturnType<typeof api.updateFile>>>()
    const project9 = slow<Awaited<ReturnType<typeof api.renameProject>>>()
    m.createFile.mockReturnValue(created.promise)
    m.updateFile.mockReturnValue(renamed.promise)
    m.renameProject.mockReturnValue(project9.promise)
    let results: Array<string | null> = []
    let pending: Promise<Array<string | null>>
    act(() => {
      pending = Promise.all([
        h.result.current.addFile('z.js'),
        h.result.current.renameFile(2, 'q.html'),
        h.result.current.rename('Else'),
      ])
    })
    h.rerender({ id: 10 })
    await act(async () => {})
    await act(async () => {
      created.done(ok(file(77, 'z.js')))
      renamed.done(ok(file(2, 'q.html')))
      project9.done(ok({ ...project(), id: 9, name: 'Else' }))
      results = await pending
    })
    expect(results).toEqual([null, null, null])
    expect(h.result.current.project?.id).toBe(10)
    expect(h.result.current.project?.name).toBe('Mine')
    expect(h.result.current.project?.files.map((f) => f.name)).toEqual(['style.css', 'index.html', 'app.js'])
  })
})

describe('useProject settle and addFile with content', () => {
  type Answer = Awaited<ReturnType<typeof api.updateFile>>
  const held = () => {
    const answers: Array<(v: Answer) => void> = []
    m.updateFile.mockImplementation(() => new Promise<Answer>((res) => answers.push(res)))
    return answers
  }
  const track = (promise: Promise<boolean>) => {
    const box: { value: boolean | undefined } = { value: undefined }
    void promise.then((v) => (box.value = v))
    return box
  }

  it('resolves true at once when nothing is unsaved', async () => {
    const h = await load()
    let value: boolean | undefined
    await act(async () => {
      value = await h.result.current.settle()
    })
    expect(value).toBe(true)
    expect(m.updateFile).not.toHaveBeenCalled()
  })

  it('sends pending edits now and resolves true only after the answer arrives', async () => {
    const h = await load()
    const answers = held()
    act(() => h.result.current.edit(2, 'a'))
    let box!: { value: boolean | undefined }
    await act(async () => {
      box = track(h.result.current.settle())
    })
    expect(m.updateFile).toHaveBeenCalledWith(9, 2, { content: 'a' }, undefined)
    expect(box.value).toBeUndefined()
    await act(async () => {
      answers[0](ok(file(2, 'index.html', 'a')))
    })
    expect(box.value).toBe(true)
  })

  it('resolves false when the save fails', async () => {
    const h = await load()
    const answers = held()
    act(() => h.result.current.edit(2, 'a'))
    let box!: { value: boolean | undefined }
    await act(async () => {
      box = track(h.result.current.settle())
    })
    await act(async () => {
      answers[0](fail('Too big.'))
    })
    expect(box.value).toBe(false)
  })

  it('resolves false at once when a file is already failed', async () => {
    const h = await load()
    m.updateFile.mockResolvedValueOnce(fail('Too big.'))
    act(() => h.result.current.edit(2, 'a'))
    await act(async () => {
      vi.advanceTimersByTime(SAVE_DELAY_MS)
    })
    expect(h.result.current.save.state).toBe('failed')
    let value: boolean | undefined
    await act(async () => {
      value = await h.result.current.settle()
    })
    expect(value).toBe(false)
  })

  it('with an edit made during the wait, resolves only after that edit is saved too', async () => {
    const h = await load()
    const answers = held()
    act(() => h.result.current.edit(2, 'a'))
    let box!: { value: boolean | undefined }
    await act(async () => {
      box = track(h.result.current.settle())
    })
    act(() => h.result.current.edit(2, 'ab'))
    await act(async () => {
      answers[0](ok(file(2, 'index.html', 'a')))
    })
    expect(box.value).toBeUndefined()
    await act(async () => {
      vi.advanceTimersByTime(SAVE_DELAY_MS)
    })
    expect(m.updateFile).toHaveBeenLastCalledWith(9, 2, { content: 'ab' }, undefined)
    expect(box.value).toBeUndefined()
    await act(async () => {
      answers[1](ok(file(2, 'index.html', 'ab')))
    })
    expect(box.value).toBe(true)
  })

  it('resolves false when the hook unmounts while it waits', async () => {
    const h = await load()
    held()
    act(() => h.result.current.edit(2, 'a'))
    let box!: { value: boolean | undefined }
    await act(async () => {
      box = track(h.result.current.settle())
    })
    expect(box.value).toBeUndefined()
    await act(async () => {
      h.unmount()
    })
    expect(box.value).toBe(false)
  })

  it('addFile posts the content and the new file holds it', async () => {
    const h = await load()
    m.createFile.mockImplementationOnce(async (_p, name, text) => ok(file(7, name, text)))
    let r: string | null = 'x'
    await act(async () => {
      r = await h.result.current.addFile('a.html', '<p>')
    })
    expect(r).toBeNull()
    expect(m.createFile).toHaveBeenCalledWith(9, 'a.html', '<p>')
    expect(content(h, 7)).toBe('<p>')
    expect(h.result.current.activeId).toBe(7)
  })
})

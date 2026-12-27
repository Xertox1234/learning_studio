import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { retryByReload } from './lazyPage'

describe('a page whose code is gone', () => {
  const gone = new Error('Failed to fetch dynamically imported module')
  beforeEach(() => sessionStorage.clear())
  afterEach(() => vi.restoreAllMocks())

  it('reloads once, then shows the error', async () => {
    const reload = vi.fn()
    void retryByReload(gone, reload)
    expect(reload).toHaveBeenCalledTimes(1)
    await expect(retryByReload(gone, reload)).rejects.toBe(gone)
    expect(reload).toHaveBeenCalledTimes(1)
  })

  it('does not reload while offline', async () => {
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false)
    const reload = vi.fn()
    await expect(retryByReload(gone, reload)).rejects.toBe(gone)
    expect(reload).not.toHaveBeenCalled()
  })
})

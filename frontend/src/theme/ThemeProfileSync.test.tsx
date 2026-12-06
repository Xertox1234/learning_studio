import { useEffect } from 'react'
import { act, render, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import axios from 'axios'
import { ThemeProvider, useTheme } from '../contexts/ThemeContext'
import ThemeProfileSync from './ThemeProfileSync'
import type { ThemeName } from './themes'

vi.mock('axios', () => ({ default: { patch: vi.fn() } }))

let mockUser: { id: number; theme?: string } | null = null
vi.mock('../contexts/AuthContext', () => ({
  useAuth: () => ({ user: mockUser, loading: false }),
}))

const toast = vi.fn()
vi.mock('react-hot-toast', () => ({ default: Object.assign(toast, { error: toast, success: toast }), toast }))

const patch = vi.mocked(axios.patch)
let api: ReturnType<typeof useTheme>

function Probe() {
  const value = useTheme()
  useEffect(() => {
    api = value
  })
  return null
}

function mount(saved: ThemeName) {
  localStorage.setItem('theme', saved)
  return render(
    <ThemeProvider>
      <ThemeProfileSync />
      <Probe />
    </ThemeProvider>,
  )
}

describe('ThemeProfileSync', () => {
  beforeEach(() => {
    patch.mockReset()
    patch.mockResolvedValue({ data: {} })
    toast.mockReset()
    localStorage.clear()
  })
  afterEach(() => {
    mockUser = null
    document.documentElement.removeAttribute('data-theme')
    document.documentElement.classList.remove('dark')
  })

  it('profile value wins over the local theme, without saving it back', async () => {
    mockUser = { id: 1, theme: 'graphite' }
    mount('frost')
    await waitFor(() => expect(api.theme).toBe('graphite'))
    expect(localStorage.getItem('theme')).toBe('graphite')
    expect(patch).not.toHaveBeenCalled()
  })

  it('fills a blank profile from the local theme, once', async () => {
    mockUser = { id: 1, theme: '' }
    mount('midnight')
    await waitFor(() => expect(patch).toHaveBeenCalledWith('/auth/theme/', { theme: 'midnight' }))
    expect(patch).toHaveBeenCalledTimes(1)
    expect(api.theme).toBe('midnight')
  })

  it('does nothing when the user object has no theme yet', async () => {
    mockUser = { id: 1 }
    mount('midnight')
    await act(async () => {})
    expect(patch).not.toHaveBeenCalled()
    expect(api.theme).toBe('midnight')
  })

  it('does nothing when the same user is replaced by a fresh object', async () => {
    mockUser = { id: 1, theme: 'graphite' }
    const view = mount('frost')
    await waitFor(() => expect(api.theme).toBe('graphite'))
    mockUser = { id: 1, theme: 'graphite' }
    view.rerender(
      <ThemeProvider>
        <ThemeProfileSync />
        <Probe />
      </ThemeProvider>,
    )
    await act(async () => {})
    expect(api.theme).toBe('graphite')
    expect(patch).not.toHaveBeenCalled()
  })

  it('saves a signed-in change', async () => {
    mockUser = { id: 1, theme: 'midnight' }
    mount('midnight')
    act(() => api.setTheme('frost'))
    await waitFor(() => expect(patch).toHaveBeenCalledWith('/auth/theme/', { theme: 'frost' }))
    expect(patch).toHaveBeenCalledTimes(1)
  })

  it('does not save a signed-out change', async () => {
    mockUser = null
    mount('midnight')
    act(() => api.setTheme('frost'))
    await Promise.resolve()
    expect(patch).not.toHaveBeenCalled()
    expect(api.theme).toBe('frost')
  })

  it('keeps the local theme, quietly, when the save fails', async () => {
    patch.mockRejectedValue(new Error('network'))
    mockUser = { id: 1, theme: 'midnight' }
    mount('midnight')
    act(() => api.setTheme('frost'))
    await waitFor(() => expect(patch).toHaveBeenCalled())
    await act(async () => {})
    expect(api.theme).toBe('frost')
    expect(toast).not.toHaveBeenCalled()
    expect(patch).toHaveBeenCalledTimes(1)
  })

  it('reconciles when the theme arrives on a later user object for the same user', async () => {
    mockUser = { id: 1 }
    const view = mount('frost')
    await act(async () => {})
    mockUser = { id: 1, theme: 'graphite' }
    view.rerender(
      <ThemeProvider>
        <ThemeProfileSync />
        <Probe />
      </ThemeProvider>,
    )
    await waitFor(() => expect(api.theme).toBe('graphite'))
    expect(patch).not.toHaveBeenCalled()
  })

  it('a failed save does not advance the known server theme', async () => {
    patch.mockRejectedValueOnce(new Error('network'))
    mockUser = { id: 1, theme: 'midnight' }
    mount('midnight')
    act(() => api.setTheme('frost'))
    await waitFor(() => expect(patch).toHaveBeenCalledTimes(1))
    await act(async () => {})
    // The server still holds midnight, so going back to it needs no save...
    act(() => api.setTheme('midnight'))
    await act(async () => {})
    expect(patch).toHaveBeenCalledTimes(1)
    // ...and picking frost again is sent again.
    act(() => api.setTheme('frost'))
    await waitFor(() => expect(patch).toHaveBeenCalledTimes(2))
    expect(patch).toHaveBeenLastCalledWith('/auth/theme/', { theme: 'frost' })
  })

  it('ignores the result of a superseded save', async () => {
    let failFirst: (e: Error) => void = () => {}
    patch.mockImplementationOnce(() => new Promise((_, rej) => { failFirst = rej }))
    mockUser = { id: 1, theme: 'midnight' }
    mount('midnight')
    act(() => api.setTheme('frost'))
    await waitFor(() => expect(patch).toHaveBeenCalledTimes(1))
    act(() => api.setTheme('graphite'))
    await waitFor(() => expect(patch).toHaveBeenCalledTimes(2))
    await act(async () => { failFirst(new Error('late')) })
    // graphite was saved by the latest request; picking it again changes nothing.
    act(() => api.setTheme('frost'))
    await waitFor(() => expect(patch).toHaveBeenCalledTimes(3))
    act(() => api.setTheme('graphite'))
    await waitFor(() => expect(patch).toHaveBeenCalledTimes(4))
  })
})

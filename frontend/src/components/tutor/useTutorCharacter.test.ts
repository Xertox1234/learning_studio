import { act, renderHook } from '@testing-library/react'
import axios from 'axios'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { TUTOR_STORAGE_KEY, useTutorCharacter } from './useTutorCharacter'

const auth: {
  user: { tutor?: string } | null
  updateUser: ReturnType<typeof vi.fn>
} = {
  user: null,
  updateUser: vi.fn(),
}
vi.mock('../../contexts/AuthContext', () => ({ useAuth: () => auth }))
vi.mock('axios', () => ({
  default: { patch: vi.fn(() => Promise.resolve({ data: {} })) },
}))
const patch = vi.mocked(axios.patch)

describe('useTutorCharacter', () => {
  beforeEach(() => {
    auth.user = null
    auth.updateUser = vi.fn()
    patch.mockClear()
    window.localStorage.clear()
  })
  afterEach(() => window.localStorage.clear())

  it('gives a new learner the default robot', () => {
    const { result } = renderHook(() => useTutorCharacter())
    expect(result.current[0]).toBe('robot')
  })

  it('keeps a signed-out choice on this device and sends nothing', () => {
    const { result } = renderHook(() => useTutorCharacter())
    act(() => result.current[1]('orb'))
    expect(result.current[0]).toBe('orb')
    expect(window.localStorage.getItem(TUTOR_STORAGE_KEY)).toBe('orb')
    expect(patch).not.toHaveBeenCalled()
    // A later page reads it back.
    expect(renderHook(() => useTutorCharacter()).result.current[0]).toBe('orb')
  })

  it('ignores a stored value that is not a tutor', () => {
    window.localStorage.setItem(TUTOR_STORAGE_KEY, 'dragon')
    expect(renderHook(() => useTutorCharacter()).result.current[0]).toBe('robot')
  })

  it("uses the profile's choice over this device's", () => {
    window.localStorage.setItem(TUTOR_STORAGE_KEY, 'floater')
    auth.user = { tutor: 'orb' }
    expect(renderHook(() => useTutorCharacter()).result.current[0]).toBe('orb')
  })

  it("falls back to this device's choice when the profile has none", () => {
    window.localStorage.setItem(TUTOR_STORAGE_KEY, 'floater')
    auth.user = { tutor: '' }
    expect(renderHook(() => useTutorCharacter()).result.current[0]).toBe('floater')
  })

  it('saves a signed-in choice on the profile and in the signed-in user', () => {
    auth.user = { tutor: '' }
    const { result } = renderHook(() => useTutorCharacter())
    act(() => result.current[1]('orb'))
    expect(patch).toHaveBeenCalledWith('/auth/tutor/', { tutor: 'orb' })
    expect(auth.updateUser).toHaveBeenCalledWith({ tutor: 'orb' })
    expect(result.current[0]).toBe('orb')
  })

  it('keeps the new tutor when the save fails', async () => {
    patch.mockRejectedValueOnce(new Error('offline'))
    auth.user = { tutor: '' }
    const { result } = renderHook(() => useTutorCharacter())
    await act(async () => result.current[1]('floater'))
    expect(result.current[0]).toBe('floater')
  })
})

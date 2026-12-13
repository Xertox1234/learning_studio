import { useCallback, useState } from 'react'
import axios from 'axios'
import { useAuth } from '../../contexts/AuthContext'
import { type Character, DEFAULT_CHARACTER, isCharacter } from './characters'

/** Where a signed-out learner's choice is kept on this device. */
export const TUTOR_STORAGE_KEY = 'tutor-character'

interface AuthSlice {
  user: { tutor?: string } | null
  updateUser?: (fields: { tutor: Character }) => void
}

function storedCharacter(): Character | null {
  try {
    const value = window.localStorage.getItem(TUTOR_STORAGE_KEY)
    return isCharacter(value) ? value : null
  } catch {
    return null
  }
}

function storeCharacter(character: Character): void {
  try {
    window.localStorage.setItem(TUTOR_STORAGE_KEY, character)
  } catch {
    // Storage can be off (private mode, quota): the choice then lasts this visit.
  }
}

/**
 * The tutor this learner has chosen, and how to choose another.
 *
 * Signed in, the choice is saved on their profile (PATCH /auth/tutor/) and
 * follows them to any device; a profile that has never chosen falls back to
 * this device's choice, then to the default. Signed out, it is kept on this
 * device. A save that fails is silent: the new tutor stays for this visit.
 */
export function useTutorCharacter(): [Character, (next: Character) => void] {
  const { user, updateUser } = useAuth() as AuthSlice
  const [onDevice, setOnDevice] = useState<Character | null>(storedCharacter)
  const saved = user?.tutor
  const character = isCharacter(saved) ? saved : (onDevice ?? DEFAULT_CHARACTER)
  const signedIn = user !== null && user !== undefined

  const choose = useCallback(
    (next: Character) => {
      setOnDevice(next)
      storeCharacter(next)
      if (!signedIn) return
      updateUser?.({ tutor: next })
      axios.patch('/auth/tutor/', { tutor: next }).catch(() => {})
    },
    [signedIn, updateUser],
  )

  return [character, choose]
}

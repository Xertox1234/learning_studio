import { describe, expect, it } from 'vitest'
import { isPublicPath } from './AuthContext'

describe('isPublicPath', () => {
  it.each(['/', '/login', '/login/', '/register', '/forum', '/forum/t/1', '/courses', '/courses/intro', '/courses/welcome', '/blog', '/blog/a-post/', '/privacy', '/terms/'])(
    'lets a signed-out visitor stay on %s',
    (path) => {
      expect(isPublicPath(path)).toBe(true)
    },
  )

  it.each(['/dashboard', '/exercises', '/playground', '/courses/intro/lessons/first', '/courses/intro/lessons', '/courses/intro/welcome', '/courses/intro/welcome/', '/blogger', '/coursesx'])(
    'sends a signed-out visitor on %s to the login page',
    (path) => {
      expect(isPublicPath(path)).toBe(false)
    },
  )
})

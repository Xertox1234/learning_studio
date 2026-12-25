import { afterEach, describe, expect, it } from 'vitest'
import { CSRF_COOKIE_NAME, readCsrfToken } from './csrfCookie'

const forget = (name: string) => {
  document.cookie = `${name}=; expires=Thu, 01 Jan 1970 00:00:00 GMT`
}

describe('readCsrfToken', () => {
  afterEach(() => {
    forget('csrftoken')
    forget(CSRF_COOKIE_NAME)
  })

  it('reads this site’s own cookie, not another project’s', () => {
    document.cookie = 'csrftoken=someone-elses'
    expect(readCsrfToken()).toBeNull()
    document.cookie = `${CSRF_COOKIE_NAME}=ours%3D`
    expect(readCsrfToken()).toBe('ours=')
  })
})

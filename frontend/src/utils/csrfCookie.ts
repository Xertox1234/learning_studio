/**
 * The readable cookie Django puts the CSRF token in.
 *
 * Must equal CSRF_COOKIE_NAME in learning_community/settings/base.py
 * (a backend test compares the two). The site has its own name for it because
 * browsers share cookies between every port of a host: another Django project
 * on localhost, using the default `csrftoken`, could leave one this app
 * cannot read, and every write would then be refused.
 */
export const CSRF_COOKIE_NAME = 'learning_studio_csrftoken'

/** The CSRF token, or null when the browser has none this page can read. */
export function readCsrfToken(): string | null {
  for (const part of document.cookie.split(';')) {
    const cookie = part.trim()
    if (cookie.startsWith(`${CSRF_COOKIE_NAME}=`)) {
      return decodeURIComponent(cookie.slice(CSRF_COOKIE_NAME.length + 1))
    }
  }
  return null
}

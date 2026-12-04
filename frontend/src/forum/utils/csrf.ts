/**
 * CSRF token for forum writes.
 *
 * Host adapter (not from plant_id_community). Django sets the token in the
 * readable `csrftoken` cookie, the same place the app's axios setup reads it
 * (src/contexts/AuthContext.jsx). The functions stay async because the forum
 * services await them.
 */
const CSRF_COOKIE = 'csrftoken';

function readCookie(name: string): string | null {
  for (const part of document.cookie.split(';')) {
    const cookie = part.trim();
    if (cookie.startsWith(`${name}=`)) {
      return decodeURIComponent(cookie.slice(name.length + 1));
    }
  }
  return null;
}

export async function getCsrfToken(): Promise<string | null> {
  return readCookie(CSRF_COOKIE);
}

/** The cookie is always current, so a refresh is just another read. */
export async function refreshCsrfToken(): Promise<string | null> {
  return readCookie(CSRF_COOKIE);
}

/** Nothing is cached; kept for the callers that clear after a CSRF failure. */
export function clearCsrfToken(): void {}

export default { getCsrfToken, clearCsrfToken, refreshCsrfToken };

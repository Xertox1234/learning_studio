/**
 * CSRF token for forum writes.
 *
 * Host adapter (not from plant_id_community). Django sets the token in a
 * readable cookie, which the whole app reads through src/utils/csrfCookie.ts.
 * The functions stay async because the forum services await them.
 */
import { readCsrfToken } from '../../utils/csrfCookie';

export async function getCsrfToken(): Promise<string | null> {
  return readCsrfToken();
}

/** The cookie is always current, so a refresh is just another read. */
export async function refreshCsrfToken(): Promise<string | null> {
  return readCsrfToken();
}

/** Nothing is cached; kept for the callers that clear after a CSRF failure. */
export function clearCsrfToken(): void {}

export default { getCsrfToken, clearCsrfToken, refreshCsrfToken };

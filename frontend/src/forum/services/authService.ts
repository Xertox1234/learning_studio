/**
 * Session upkeep for forum requests.
 *
 * Host adapter (not from plant_id_community). This project signs users in
 * with two httpOnly cookies: an access token that lasts 15 minutes and a
 * refresh token that lasts a week. JavaScript cannot see either. Forum
 * reading is public, so a request sent after the access cookie has expired
 * does not fail: it is answered as a guest, without the reader's unread
 * marks or permissions. To avoid that, a signed-in reader's access token is
 * renewed before a forum request when it may be close to expiring.
 */
import { AUTH_BASE } from '../config/api';
import { getCsrfToken } from '../utils/csrf';
import { clearAllDrafts } from '../utils/forumDrafts';
import { logger } from '../utils/logger';

/** Renew when the token is older than this. Well inside its 15 minutes. */
const REFRESH_AFTER_MS = 10 * 60 * 1000;

let signedIn = false;
let lastRefreshAt = 0;
let lastFailureAt = 0;
let inFlight: Promise<boolean> | null = null;

/**
 * After a refused renewal, do not ask again for this long. Without it, a
 * reader whose refresh cookie has died while the app still shows them signed
 * in would send a doomed renewal before every forum request, polls included.
 */
const RETRY_AFTER_FAILURE_MS = 60 * 1000;

/** Called by the auth adapter whenever the app's signed-in state changes. */
export function setSignedIn(value: boolean): void {
  if (value !== signedIn) {
    lastRefreshAt = 0;
    lastFailureAt = 0;
    // Drafts are stored per topic, not per user: drop them on sign-out so the
    // next person on this device does not find them in their composer.
    if (!value) clearAllDrafts();
  }
  signedIn = value;
}

/**
 * Ask the server for a new access cookie. Resolves true when it was issued.
 * Concurrent callers share one request.
 */
export function refreshAccessToken(): Promise<boolean> {
  if (inFlight) return inFlight;
  if (Date.now() - lastFailureAt < RETRY_AFTER_FAILURE_MS) return Promise.resolve(false);
  inFlight = (async () => {
    try {
      const token = await getCsrfToken();
      const response = await fetch(`${AUTH_BASE}/refresh/`, {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          ...(token && { 'X-CSRFToken': token }),
        },
      });
      if (response.ok) lastRefreshAt = Date.now();
      else lastFailureAt = Date.now();
      return response.ok;
    } catch (error) {
      logger.warn('[forum] Could not renew the session', { error: String(error) });
      lastFailureAt = Date.now();
      return false;
    } finally {
      inFlight = null;
    }
  })();
  return inFlight;
}

/** Renew the access token first if a signed-in reader's may have expired. */
export async function ensureFreshSession(): Promise<void> {
  if (!signedIn) return;
  if (Date.now() - lastRefreshAt < REFRESH_AFTER_MS) return;
  await refreshAccessToken();
}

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
let lastFailureWasRefusal = false;
let inFlight: Promise<boolean> | null = null;

/**
 * After a refused renewal, do not ask again for this long. Without it, a
 * reader whose refresh cookie has died while the app still shows them signed
 * in would send a doomed renewal before every forum request, polls included.
 */
const RETRY_AFTER_FAILURE_MS = 60 * 1000;
/** After a request that never got an answer, wait only this long. */
const RETRY_AFTER_ERROR_MS = 5 * 1000;

/** Called by the auth adapter whenever the app's signed-in state changes. */
export function setSignedIn(value: boolean): void {
  if (value !== signedIn) {
    lastRefreshAt = 0;
    lastFailureAt = 0;
  }
  signedIn = value;
}

const DRAFT_OWNER_KEY = 'forum-drafts-owner';
let knownDraftOwner: string | null = null;

/**
 * Composer drafts are stored per topic, not per user. Remember whose they
 * are, and drop them when a different user turns up in this tab. Signing out
 * clears them too (the app's `logout`); a failed "who am I" check does not,
 * so a network error cannot cost a signed-in user their drafts.
 */
export function noteDraftOwner(userId: number | null): void {
  if (userId === null) return;
  const owner = String(userId);
  if (owner === knownDraftOwner) return;
  knownDraftOwner = owner;
  try {
    const previous = sessionStorage.getItem(DRAFT_OWNER_KEY);
    if (previous !== null && previous !== owner) clearAllDrafts();
    sessionStorage.setItem(DRAFT_OWNER_KEY, owner);
  } catch {
    /* storage unavailable: nothing to protect */
  }
}

const SIGN_OUT_SIGNAL_KEY = 'forum-signed-out-at';

/**
 * Called by the app's `logout`. Drops this tab's drafts and tells the other
 * tabs to drop theirs: sessionStorage is per tab, so a tab left open on a
 * thread would otherwise keep the previous user's draft.
 */
export function clearDraftsOnSignOut(): void {
  clearAllDrafts();
  try {
    localStorage.setItem(SIGN_OUT_SIGNAL_KEY, String(Date.now()));
  } catch {
    /* storage unavailable */
  }
}

if (typeof window !== 'undefined') {
  window.addEventListener('storage', (event) => {
    if (event.key === SIGN_OUT_SIGNAL_KEY) clearAllDrafts();
  });
}

/**
 * After `refreshAccessToken` resolved false: did the server say there is no
 * session to renew (401, or 400 when there is no refresh cookie)? False means
 * the request failed or the server had a fault, so the session may be good.
 */
export function wasRenewalRefused(): boolean {
  return lastFailureWasRefusal;
}

/**
 * Let the next renewal go out at once. For something the user asked for, like
 * "try again" or logging out: the pause after a failure is there for polls.
 * A refusal keeps its pause, because asking again would not change it.
 */
export function skipRenewalPause(): void {
  if (!lastFailureWasRefusal) lastFailureAt = 0;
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
      if (response.ok) {
        lastRefreshAt = Date.now();
        return true;
      }
      lastFailureWasRefusal = response.status === 400 || response.status === 401;
      lastFailureAt = Date.now();
      // A server fault passes sooner than a refusal, like the thrown request below.
      if (response.status >= 500) lastFailureAt -= RETRY_AFTER_FAILURE_MS - RETRY_AFTER_ERROR_MS;
      return false;
    } catch (error) {
      logger.warn('[forum] Could not renew the session', { error: String(error) });
      // A thrown request (offline, server restarting) gets a short pause, not
      // the full one: the session is probably still good.
      lastFailureWasRefusal = false;
      lastFailureAt = Date.now() - RETRY_AFTER_FAILURE_MS + RETRY_AFTER_ERROR_MS;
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

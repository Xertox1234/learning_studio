/**
 * `fetch` for forum requests: cookies, CSRF token and session renewal.
 *
 * Host adapter. The CSRF retry is plant_id_community's; the session handling
 * is this project's (see services/authService.ts).
 */
import { getCsrfToken, refreshCsrfToken } from './csrf';
import { ensureFreshSession, refreshAccessToken } from '../services/authService';

const CSRF_FAILED = 'CSRF Failed';

/** True for DRF's CSRF refusal, a 403 whose text starts "CSRF Failed". */
export function isCsrfFailure(value: unknown): boolean {
  if (typeof value === 'string') return value.includes(CSRF_FAILED);
  if (typeof value !== 'object' || value === null) return false;
  const { message, detail } = value as { message?: unknown; detail?: unknown };
  return [message, detail].some((v) => typeof v === 'string' && v.includes(CSRF_FAILED));
}

function withToken(init: RequestInit, token: string | null): RequestInit {
  return {
    ...init,
    credentials: 'include',
    headers: {
      ...(init.headers as Record<string, string> | undefined),
      ...(token && { 'X-CSRFToken': token }),
    },
  };
}

export async function csrfFetch(url: string, init: RequestInit = {}): Promise<Response> {
  await ensureFreshSession();
  let response = await fetch(url, withToken(init, await getCsrfToken()));

  // 401: the access cookie expired or is no longer valid. Renew it once and
  // send the request again; if that fails the caller gets the 401.
  if (response.status === 401 && (await refreshAccessToken())) {
    response = await fetch(url, withToken(init, await getCsrfToken()));
  }
  if (response.status !== 403) return response;

  // Peek without consuming the caller's body.
  const peek = typeof response.clone === 'function' ? response.clone() : response;
  const body: unknown = await peek.json().catch(() => null);
  if (!isCsrfFailure(body)) return response;

  const fresh = await refreshCsrfToken();
  if (!fresh) return response;
  return fetch(url, withToken(init, fresh));
}

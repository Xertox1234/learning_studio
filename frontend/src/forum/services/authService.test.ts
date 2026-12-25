import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

type AuthService = typeof import('./authService');
type CsrfFetch = typeof import('../utils/csrfFetch');

const reply = (status: number, body: unknown = {}) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });

const isRefresh = (call: unknown[]) => String(call[0]).endsWith('/auth/refresh/');

describe('forum session upkeep', () => {
  let auth: AuthService;
  let csrfFetch: CsrfFetch['csrfFetch'];
  let fetchMock: ReturnType<typeof vi.fn>;

  beforeEach(async () => {
    vi.resetModules(); // the module keeps its state in module variables
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-01-01T12:00:00Z'));
    fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    auth = await import('./authService');
    ({ csrfFetch } = await import('../utils/csrfFetch'));
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('sends nothing for a guest', async () => {
    await auth.ensureFreshSession();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('renews once for a signed-in reader, then waits ten minutes', async () => {
    fetchMock.mockImplementation(async () => reply(200));
    auth.setSignedIn(true);
    await auth.ensureFreshSession();
    await auth.ensureFreshSession();
    expect(fetchMock.mock.calls.filter(isRefresh)).toHaveLength(1);

    vi.advanceTimersByTime(11 * 60 * 1000);
    await auth.ensureFreshSession();
    expect(fetchMock.mock.calls.filter(isRefresh)).toHaveLength(2);
  });

  it('shares one request between concurrent callers', async () => {
    fetchMock.mockImplementation(async () => reply(200));
    const results = await Promise.all([auth.refreshAccessToken(), auth.refreshAccessToken()]);
    expect(results).toEqual([true, true]);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('does not ask again for a minute after a refusal', async () => {
    fetchMock.mockImplementation(async () => reply(401));
    auth.setSignedIn(true);
    expect(await auth.refreshAccessToken()).toBe(false);
    expect(await auth.refreshAccessToken()).toBe(false);
    await auth.ensureFreshSession();
    expect(fetchMock).toHaveBeenCalledTimes(1);

    vi.advanceTimersByTime(61 * 1000);
    await auth.refreshAccessToken();
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it.each([
    [400, true], // no refresh cookie
    [401, true],
    [403, false],
    [500, false],
  ])('knows whether a %s means there is no session (%s)', async (status, refused) => {
    fetchMock.mockImplementation(async () => reply(status));
    expect(await auth.refreshAccessToken()).toBe(false);
    expect(auth.wasRenewalRefused()).toBe(refused);
  });

  it.each([
    ['the request fails', () => Promise.reject(new TypeError('offline'))],
    ['the server has a fault', async () => reply(503)],
  ])('asks again after a short pause when %s', async (_name, answer) => {
    fetchMock.mockImplementation(answer);
    expect(await auth.refreshAccessToken()).toBe(false);
    expect(auth.wasRenewalRefused()).toBe(false);
    expect(await auth.refreshAccessToken()).toBe(false);
    expect(fetchMock).toHaveBeenCalledTimes(1);

    vi.advanceTimersByTime(6 * 1000);
    fetchMock.mockImplementation(async () => reply(200));
    expect(await auth.refreshAccessToken()).toBe(true);
  });

  it('asks again at once when told to, but not after a refusal', async () => {
    fetchMock.mockImplementation(async () => reply(403));
    await auth.refreshAccessToken();
    auth.skipRenewalPause();
    fetchMock.mockImplementation(async () => reply(401));
    await auth.refreshAccessToken();
    expect(fetchMock).toHaveBeenCalledTimes(2);

    auth.skipRenewalPause();
    await auth.refreshAccessToken();
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('retries a request once after a 401, with a renewed session', async () => {
    const statuses = [401, 200, 200]; // request, refresh, request again
    fetchMock.mockImplementation(async () => reply(statuses.shift() ?? 500));
    const response = await csrfFetch('/api/v1/forum/boards/');
    expect(response.status).toBe(200);
    expect(fetchMock.mock.calls.map((call) => String(call[0]))).toEqual([
      '/api/v1/forum/boards/',
      '/api/v1/auth/refresh/',
      '/api/v1/forum/boards/',
    ]);
  });

  it('gives the caller the 401 when renewal is refused, without looping', async () => {
    fetchMock.mockImplementation(async () => reply(401));
    const response = await csrfFetch('/api/v1/forum/notifications/unread-count/');
    expect(response.status).toBe(401);
    expect(fetchMock).toHaveBeenCalledTimes(2); // the request and one refresh
  });

  it('sends the CSRF cookie as a header', async () => {
    document.cookie = 'learning_studio_csrftoken=abc123';
    fetchMock.mockImplementation(async () => reply(201));
    await csrfFetch('/api/v1/forum/topics/1/posts/', { method: 'POST' });
    const init = fetchMock.mock.calls[0][1] as RequestInit;
    expect((init.headers as Record<string, string>)['X-CSRFToken']).toBe('abc123');
    expect(init.credentials).toBe('include');
  });
});

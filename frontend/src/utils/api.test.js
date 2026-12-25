/**
 * Unit tests for the API client: axios-style `params` serialization and the
 * renew-once-and-retry handling of a 401.
 */

import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'

vi.mock('../forum/services/authService', () => ({
  refreshAccessToken: vi.fn(),
}))

import { refreshAccessToken } from '../forum/services/authService'
import { api, apiRequest } from './api'

const reply = (status, body = {}) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })

describe('api client', () => {
  let fetchMock

  beforeEach(() => {
    fetchMock = vi.fn()
    vi.stubGlobal('fetch', fetchMock)
    vi.mocked(refreshAccessToken).mockReset()
    vi.spyOn(console, 'log').mockImplementation(() => {})
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    vi.spyOn(console, 'error').mockImplementation(() => {})
  })

  afterEach(() => {
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
  })

  test('serializes api.get params into the URL and keeps them out of the fetch init', async () => {
    fetchMock.mockImplementation(async () => reply(200, { ok: true }))

    const result = await api.get('/courses/', {
      params: { page: 2, q: 'hi there', empty: '', skipped: undefined, missing: null },
    })

    expect(result.data).toEqual({ ok: true })
    const [url, init] = fetchMock.mock.calls[0]
    // getApiBaseUrl() may prefix the Django origin on dev ports; the path and
    // query are what this fix owns.
    expect(String(url)).toContain('/api/v1/courses/?page=2&q=hi+there&empty=')
    expect(String(url)).not.toContain('skipped')
    expect(String(url)).not.toContain('missing')
    expect(init).not.toHaveProperty('params')
  })

  test('preserves an existing query string when adding params', async () => {
    fetchMock.mockImplementation(async () => reply(200, {}))

    await api.get('/courses/?foo=1', { params: { page: 2 } })

    const [url] = fetchMock.mock.calls[0]
    expect(String(url)).toContain('/api/v1/courses/?foo=1&page=2')
  })

  test('serializes params for api.post as well', async () => {
    fetchMock.mockImplementation(async () => reply(200, {}))

    await api.post('/things/', { name: 'x' }, { params: { draft: true } })

    const [url, init] = fetchMock.mock.calls[0]
    expect(String(url)).toContain('/api/v1/things/?draft=true')
    expect(init).not.toHaveProperty('params')
    expect(init.method).toBe('POST')
  })

  test('renews once on a 401 and returns the retried response', async () => {
    document.cookie = 'learning_studio_csrftoken=old-token'
    vi.mocked(refreshAccessToken).mockResolvedValue(true)
    const statuses = [401, 200]
    fetchMock.mockImplementation(async () => {
      const status = statuses.shift() ?? 500
      if (status === 401) document.cookie = 'learning_studio_csrftoken=new-token'
      return reply(status, { attempt: status })
    })

    const response = await apiRequest('/api/v1/projects/', {
      method: 'POST',
      body: JSON.stringify({}),
    })

    expect(response.status).toBe(200)
    expect(await response.json()).toEqual({ attempt: 200 })
    expect(refreshAccessToken).toHaveBeenCalledTimes(1)
    expect(fetchMock).toHaveBeenCalledTimes(2)
    // The retry is rebuilt, so it carries the fresh CSRF token.
    expect(fetchMock.mock.calls[0][1].headers['X-CSRFToken']).toBe('old-token')
    expect(fetchMock.mock.calls[1][1].headers['X-CSRFToken']).toBe('new-token')
  })

  test('retries exactly once when the retry is also refused', async () => {
    vi.mocked(refreshAccessToken).mockResolvedValue(true)
    fetchMock.mockImplementation(async () => reply(401))

    const response = await apiRequest('/api/v1/projects/')

    expect(response.status).toBe(401)
    expect(refreshAccessToken).toHaveBeenCalledTimes(1)
    expect(fetchMock).toHaveBeenCalledTimes(2)
  })

  test('renews for a slug that merely contains "auth"', async () => {
    vi.mocked(refreshAccessToken).mockResolvedValue(true)
    fetchMock
      .mockResolvedValueOnce(reply(401))
      .mockResolvedValueOnce(reply(200, { ok: true }))

    const response = await apiRequest('/api/v1/learning/courses/auth/lessons/intro/')

    expect(response.status).toBe(200)
    expect(refreshAccessToken).toHaveBeenCalledTimes(1)
  })

  test('never renews on an /auth/ URL', async () => {
    fetchMock.mockImplementation(async () => reply(401))

    const response = await apiRequest('/api/v1/auth/login/', {
      method: 'POST',
      body: JSON.stringify({}),
    })

    expect(response.status).toBe(401)
    expect(refreshAccessToken).not.toHaveBeenCalled()
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })

  test('returns the original 401 when renewal fails', async () => {
    vi.mocked(refreshAccessToken).mockResolvedValue(false)
    fetchMock.mockImplementation(async () => reply(401, { detail: 'no' }))

    const response = await apiRequest('/api/v1/projects/')

    expect(response.status).toBe(401)
    expect(await response.json()).toEqual({ detail: 'no' })
    expect(refreshAccessToken).toHaveBeenCalledTimes(1)
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })

  test('returns the original 401 when renewal throws', async () => {
    vi.mocked(refreshAccessToken).mockRejectedValue(new Error('offline'))
    fetchMock.mockImplementation(async () => reply(401))

    const response = await apiRequest('/api/v1/projects/')

    expect(response.status).toBe(401)
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })

  test.each([
    ['get', () => api.get('/things/')],
    ['post', () => api.post('/things/', {})],
    ['put', () => api.put('/things/', {})],
    ['delete', () => api.delete('/things/')],
  ])('a refused api.%s carries the parsed body, or the text of one that is not JSON', async (_name, send) => {
    fetchMock.mockResolvedValueOnce(reply(400, { error: 'The course is full' }))
    await expect(send()).rejects.toMatchObject({
      message: 'HTTP error! status: 400',
      response: { status: 400, data: { error: 'The course is full' } },
    })

    fetchMock.mockResolvedValueOnce(new Response('<h1>Bad gateway</h1>', { status: 502 }))
    await expect(send()).rejects.toMatchObject({
      response: { status: 502, data: '<h1>Bad gateway</h1>' },
    })
  })

  test('does not renew or resend a request whose body is a stream', async () => {
    // A renewal would succeed, so only the stream keeps the request from going out again.
    vi.mocked(refreshAccessToken).mockResolvedValue(true)
    fetchMock.mockImplementation(async () => reply(401, { detail: 'expired' }))

    const response = await apiRequest('/api/v1/projects/', {
      method: 'POST',
      body: new ReadableStream(),
    })

    expect(response.status).toBe(401)
    expect(await response.json()).toEqual({ detail: 'expired' })
    expect(refreshAccessToken).not.toHaveBeenCalled()
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })

  test('concurrent 401s share one renewal', async () => {
    vi.mocked(refreshAccessToken).mockImplementation(
      () => new Promise((resolve) => setTimeout(() => resolve(true), 10)),
    )
    let calls = 0
    fetchMock.mockImplementation(async () => {
      calls += 1
      return reply(calls <= 2 ? 401 : 200)
    })

    const [first, second] = await Promise.all([
      apiRequest('/api/v1/projects/'),
      apiRequest('/api/v1/courses/'),
    ])

    expect(first.status).toBe(200)
    expect(second.status).toBe(200)
    expect(refreshAccessToken).toHaveBeenCalledTimes(1)
    expect(fetchMock).toHaveBeenCalledTimes(4)
  })
})

import { apiRequest } from '../utils/api'
import { refreshAccessToken } from '../forum/services/authService'
import type { ChatState, Project, ProjectFile, ProjectSummary, SuggestedFile } from './types'

// `remaining` is the chat's count of questions left today, when a refusal carries it.
export type Result<T> = { ok: true; data: T } | { ok: false; status: number; error: string; remaining?: number }

const UNREACHABLE = 'Could not reach the server.'
const GENERIC = 'Something went wrong. Try again.'
const SIGNED_OUT = 'You are signed out. Sign in again in another tab, then press Try again.'

// The access cookie lasts 15 minutes and apiRequest never renews it, so autosave would stop
// for good. Requests refused at the same moment share one renewal.
let renewing: Promise<boolean> | null = null
function renewOnce(): Promise<boolean> {
  renewing ??= refreshAccessToken().finally(() => {
    renewing = null
  })
  return renewing
}

async function refusal(response: Response): Promise<{ error: string; remaining?: number }> {
  try {
    const body: unknown = await response.json()
    if (body && typeof body === 'object') {
      const { error, detail, remaining } = body as { error?: unknown; detail?: unknown; remaining?: unknown }
      const extra = typeof remaining === 'number' ? { remaining } : {}
      if (typeof error === 'string' && error) return { error, ...extra }
      if (typeof detail === 'string' && detail) return { error: detail, ...extra }
      return { error: GENERIC, ...extra }
    }
  } catch {
    // Not JSON (a 500 page, say): fall through to the generic sentence.
  }
  return { error: GENERIC }
}

async function send<T>(url: string, init: RequestInit = {}): Promise<Result<T>> {
  let response: Response
  try {
    response = await apiRequest(url, init)
    if (response.status === 401) {
      if (!(await renewOnce().catch(() => false))) return { ok: false, status: 401, error: SIGNED_OUT }
      response = await apiRequest(url, init)
      if (response.status === 401) return { ok: false, status: 401, error: SIGNED_OUT }
    }
  } catch {
    return { ok: false, status: 0, error: UNREACHABLE }
  }
  if (!response.ok) {
    return { ok: false, status: response.status, ...(await refusal(response)) }
  }
  if (response.status === 204) return { ok: true, data: undefined as T }
  try {
    return { ok: true, data: (await response.json()) as T }
  } catch {
    return { ok: false, status: response.status, error: GENERIC }
  }
}

const json = (method: string, body: unknown): RequestInit => ({ method, body: JSON.stringify(body) })

const projectUrl = (id: number) => `/api/v1/projects/${id}/`
const fileUrl = (projectId: number, fileId: number) => `/api/v1/projects/${projectId}/files/${fileId}/`

export const listProjects = () => send<ProjectSummary[]>('/api/v1/projects/')

export const createProject = (name?: string) =>
  send<Project>('/api/v1/projects/', json('POST', name === undefined ? {} : { name }))

export const getProject = (id: number) => send<Project>(projectUrl(id))

export const renameProject = (id: number, name: string) => send<Project>(projectUrl(id), json('PATCH', { name }))

export const deleteProject = (id: number) => send<void>(projectUrl(id), { method: 'DELETE' })

export const createFile = (projectId: number, name: string, content?: string) =>
  send<ProjectFile>(
    `/api/v1/projects/${projectId}/files/`,
    json('POST', content === undefined ? { name } : { name, content }),
  )

export const updateFile = (
  projectId: number,
  fileId: number,
  patch: { name?: string; content?: string },
  opts: { keepalive?: boolean } = {},
) => send<ProjectFile>(fileUrl(projectId, fileId), { ...json('PATCH', patch), ...(opts.keepalive ? { keepalive: true } : {}) })

export const deleteFile = (projectId: number, fileId: number) =>
  send<void>(fileUrl(projectId, fileId), { method: 'DELETE' })

const chatUrl = (projectId: number) => `/api/v1/projects/${projectId}/chat/`

export const getChat = (projectId: number) => send<ChatState>(chatUrl(projectId))

export const sendChat = (projectId: number, message: string) =>
  send<{ id: number; say: string; files: SuggestedFile[]; remaining: number }>(
    chatUrl(projectId),
    json('POST', { message }),
  )

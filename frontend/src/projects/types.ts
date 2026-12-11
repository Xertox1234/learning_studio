export type ProjectFile = {
  id: number
  name: string
  content: string
  updated_at: string
}

export type ProjectSummary = {
  id: number
  name: string
  kind: 'web'
  updated_at: string
}

export type Project = ProjectSummary & { files: ProjectFile[] }

export type ConsoleLevel = 'log' | 'info' | 'warn' | 'error'

export type ConsoleEntry = {
  id: number
  level: ConsoleLevel
  text: string
  file?: string
  line?: number
}

export type PreviewMessage =
  | { type: 'ready' }
  | { type: 'console'; level: ConsoleLevel; text: string; file?: string; line?: number }
  | { type: 'navigate'; file: string }

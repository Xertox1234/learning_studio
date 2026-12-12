import type { ProjectFile, SuggestedFile } from './types'

export type ApplyTarget = {
  files: ProjectFile[]
  edit(id: number, content: string): void
  open(id: number): void
  addFile(name: string, content?: string): Promise<string | null>
}

export type ApplyResult = { ok: true; undo: { fileId: number; content: string } | null } | { ok: false; error: string }

export const findByName = (files: ProjectFile[], name: string): ProjectFile | undefined => {
  const lower = name.toLowerCase()
  return files.find((f) => f.name.toLowerCase() === lower)
}

// How a suggestion compares with the project as it is now.
export function suggestionState(files: ProjectFile[], s: SuggestedFile): 'new' | 'changed' | 'same' {
  const match = findByName(files, s.name)
  if (!match) return 'new'
  return match.content === s.content ? 'same' : 'changed'
}

// Matches the file by name at the moment of Apply: an existing file is replaced (and its old
// content returned for Undo), otherwise the file is created.
export async function applySuggestion(p: ApplyTarget, s: SuggestedFile): Promise<ApplyResult> {
  const match = findByName(p.files, s.name)
  if (match) {
    const undo = { fileId: match.id, content: match.content }
    p.edit(match.id, s.content)
    p.open(match.id)
    return { ok: true, undo }
  }
  const refusal = await p.addFile(s.name, s.content)
  if (refusal !== null) return { ok: false, error: refusal }
  return { ok: true, undo: null }
}

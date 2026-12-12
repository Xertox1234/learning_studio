import { useState } from 'react'
import { act, renderHook } from '@testing-library/react'
import { describe, it, expect, vi } from 'vitest'
import { useSuggestionApply } from './useSuggestionApply'
import type { ProjectFile, SuggestedFile } from './types'

const file = (id: number, name: string, content: string): ProjectFile => ({ id, name, content, updated_at: '' })

// The hook over a files list that edit and addFile really change, as useProject does.
function setup(initial: ProjectFile[], create: (name: string) => Promise<string | null> = () => Promise.resolve(null)) {
  const edit = vi.fn<(id: number, content: string) => void>()
  const open = vi.fn<(id: number) => void>()
  const addFile = vi.fn<(name: string, content?: string) => Promise<string | null>>()
  let nextId = 100
  const hook = renderHook(() => {
    const [files, setFiles] = useState(initial)
    const suggestions = useSuggestionApply({
      files,
      edit: (id, content) => {
        edit(id, content)
        setFiles((fs) => fs.map((f) => (f.id === id ? { ...f, content } : f)))
      },
      open,
      addFile: async (name, content) => {
        addFile(name, content)
        const refusal = await create(name)
        if (refusal === null) setFiles((fs) => [...fs, file(nextId++, name, content ?? '')])
        return refusal
      },
    })
    return { suggestions, files, setFiles }
  })
  return { hook, edit, open, addFile }
}

const css: SuggestedFile = { name: 'style.css', content: 'b {}' }

describe('useSuggestionApply', () => {
  it('applies a changed file, offers Undo, and Undo puts back the old content', async () => {
    const { hook, edit } = setup([file(2, 'style.css', 'a {}')])
    expect(hook.result.current.suggestions.stateOf(1, css)).toEqual({ applied: false, undoable: false, error: null })
    await act(() => hook.result.current.suggestions.apply(1, css))
    expect(hook.result.current.suggestions.stateOf(1, css)).toEqual({ applied: true, undoable: true, error: null })
    act(() => hook.result.current.suggestions.undo(1, css))
    expect(edit).toHaveBeenLastCalledWith(2, 'a {}')
    expect(hook.result.current.suggestions.stateOf(1, css)).toEqual({ applied: false, undoable: false, error: null })
  })

  it('keeps Undo through later edits, and drops it once the file is deleted', async () => {
    const { hook } = setup([file(2, 'style.css', 'a {}')])
    await act(() => hook.result.current.suggestions.apply(1, css))
    act(() => hook.result.current.setFiles([file(2, 'style.css', 'c {}')]))
    expect(hook.result.current.suggestions.stateOf(1, css).undoable).toBe(true)
    act(() => hook.result.current.setFiles([]))
    expect(hook.result.current.suggestions.stateOf(1, css)).toEqual({ applied: false, undoable: false, error: null })
  })

  it('marks a new file as added until the learner changes or deletes it', async () => {
    const page: SuggestedFile = { name: 'about.html', content: '<h1>' }
    const { hook, addFile } = setup([])
    await act(() => hook.result.current.suggestions.apply(1, page))
    expect(addFile).toHaveBeenCalledWith('about.html', '<h1>')
    expect(hook.result.current.suggestions.stateOf(1, page)).toEqual({ applied: true, undoable: false, error: null })
    act(() => hook.result.current.setFiles([file(100, 'about.html', '<h2>')]))
    expect(hook.result.current.suggestions.stateOf(1, page).applied).toBe(false)
  })

  it('keeps the refusal sentence for the card and clears it when Apply is pressed again', async () => {
    let refusal: string | null = 'A project can have up to 20 files.'
    const { hook } = setup([], () => Promise.resolve(refusal))
    const page: SuggestedFile = { name: 'about.html', content: '<h1>' }
    await act(() => hook.result.current.suggestions.apply(1, page))
    expect(hook.result.current.suggestions.stateOf(1, page)).toEqual({
      applied: false,
      undoable: false,
      error: 'A project can have up to 20 files.',
    })
    refusal = null
    await act(() => hook.result.current.suggestions.apply(1, page))
    expect(hook.result.current.suggestions.stateOf(1, page)).toEqual({ applied: true, undoable: false, error: null })
  })

  it('drops the other reply’s Undo when a second reply is applied to the same file', async () => {
    const { hook, edit } = setup([file(2, 'style.css', 'a {}')])
    const second: SuggestedFile = { name: 'Style.css', content: 'c {}' }
    await act(() => hook.result.current.suggestions.apply(1, css))
    await act(() => hook.result.current.suggestions.apply(2, second))
    expect(hook.result.current.suggestions.stateOf(1, css).undoable).toBe(false)
    expect(hook.result.current.suggestions.stateOf(2, second).undoable).toBe(true)
    act(() => hook.result.current.suggestions.undo(2, second))
    // Back to what the file held when the second reply was applied.
    expect(edit).toHaveBeenLastCalledWith(2, 'b {}')
  })

  it('drops an earlier "added" record when another reply then replaces that file', async () => {
    const { hook } = setup([])
    const first: SuggestedFile = { name: 'about.html', content: '<h1>' }
    const second: SuggestedFile = { name: 'About.html', content: '<h2>' }
    await act(() => hook.result.current.suggestions.apply(1, first))
    await act(() => hook.result.current.suggestions.apply(2, second))
    expect(hook.result.current.suggestions.stateOf(2, second)).toEqual({ applied: true, undoable: true, error: null })
    // Put the first content back by hand: the first card must not claim it was added.
    act(() => hook.result.current.setFiles([file(100, 'about.html', '<h1>')]))
    expect(hook.result.current.suggestions.stateOf(1, first).applied).toBe(false)
  })

  it('ignores a second Apply on the same card while the first is still creating the file', async () => {
    let finish: (value: string | null) => void = () => {}
    const { hook, addFile } = setup([], () => new Promise((resolve) => (finish = resolve)))
    const page: SuggestedFile = { name: 'about.html', content: '<h1>' }
    let first: Promise<boolean> = Promise.resolve(false)
    act(() => {
      first = hook.result.current.suggestions.apply(1, page)
    })
    await act(() => hook.result.current.suggestions.apply(1, page))
    expect(addFile).toHaveBeenCalledTimes(1)
    await act(async () => {
      finish(null)
      await first
    })
    expect(hook.result.current.suggestions.stateOf(1, page).applied).toBe(true)
  })

  it('matches against the latest files, not those of an earlier render', async () => {
    const { hook, edit, addFile } = setup([])
    const apply = hook.result.current.suggestions.apply // captured before the file existed
    act(() => hook.result.current.setFiles([file(5, 'style.css', 'a {}')]))
    await act(() => apply(1, css))
    expect(addFile).not.toHaveBeenCalled()
    expect(edit).toHaveBeenCalledWith(5, 'b {}')
  })

  it('tells the caller whether the suggestion was applied', async () => {
    let refusal: string | null = 'A project can have up to 20 files.'
    let finish: (value: string | null) => void = () => {}
    let slow = false
    const { hook } = setup([file(2, 'style.css', 'a {}')], () =>
      slow ? new Promise((resolve) => (finish = resolve)) : Promise.resolve(refusal),
    )
    const page: SuggestedFile = { name: 'about.html', content: '<h1>' }
    let result: boolean | undefined
    await act(async () => {
      result = await hook.result.current.suggestions.apply(1, css)
    })
    expect(result).toBe(true)
    await act(async () => {
      result = await hook.result.current.suggestions.apply(2, page)
    })
    expect(result).toBe(false)
    refusal = null
    slow = true
    let first: Promise<boolean> = Promise.resolve(false)
    act(() => {
      first = hook.result.current.suggestions.apply(3, page)
    })
    await act(async () => {
      result = await hook.result.current.suggestions.apply(3, page)
    })
    // A second press while the first is still running is ignored.
    expect(result).toBe(false)
    await act(async () => {
      finish(null)
      result = await first
    })
    expect(result).toBe(true)
  })
})

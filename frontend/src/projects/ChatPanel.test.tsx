import { useState } from 'react'
import { render, screen, cleanup, within, fireEvent } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { describe, it, expect, vi, afterEach } from 'vitest'
import ChatPanel from './ChatPanel'
import { useSuggestionApply } from './useSuggestionApply'
import type { useProjectChat } from './useProjectChat'
import type { ChatMessage, ProjectFile, SuggestedFile } from './types'

type Chat = ReturnType<typeof useProjectChat>

afterEach(cleanup)

const file = (id: number, name: string, content: string): ProjectFile => ({ id, name, content, updated_at: '' })

const message = (over: Partial<ChatMessage> = {}): ChatMessage => ({
  id: 1,
  question: 'make the button round',
  say: 'I rounded the corners.',
  files: [],
  status: 'answered',
  created_at: '',
  ...over,
})

function makeChat(over: Partial<Chat> = {}): Chat {
  return {
    status: 'ready',
    messages: [],
    remaining: 27,
    waiting: false,
    slow: false,
    error: null,
    send: vi.fn<(text: string) => Promise<boolean>>().mockResolvedValue(true),
    ...over,
  }
}

type Spies = {
  edit: ReturnType<typeof vi.fn<(id: number, content: string) => void>>
  open: ReturnType<typeof vi.fn<(id: number) => void>>
  addFile: ReturnType<typeof vi.fn<(name: string, content?: string) => Promise<string | null>>>
  onReview: ReturnType<typeof vi.fn<(messageId: number, file: SuggestedFile) => void>>
}

type HarnessProps = { chat: Chat; initial: ProjectFile[]; canUseAi: boolean; refusal: string | null; spies: Spies }

// Owns the files as useProject would, so Apply and Undo change what the cards see.
function Harness({ chat, initial, canUseAi, refusal, spies }: HarnessProps) {
  const [files, setFiles] = useState(initial)
  const suggestions = useSuggestionApply({
    files,
    edit: (id, content) => {
      spies.edit(id, content)
      setFiles((fs) => fs.map((f) => (f.id === id ? { ...f, content } : f)))
    },
    open: spies.open,
    addFile: async (name, content) => {
      await spies.addFile(name, content)
      if (refusal === null) setFiles((fs) => [...fs, file(100, name, content ?? '')])
      return refusal
    },
  })
  return (
    <MemoryRouter>
      <ChatPanel chat={chat} files={files} suggestions={suggestions} canUseAi={canUseAi} onReview={spies.onReview} />
    </MemoryRouter>
  )
}

function setup(
  chat: Chat,
  { files = [] as ProjectFile[], canUseAi = true, refusal = null as string | null } = {},
) {
  const spies: Spies = {
    edit: vi.fn<(id: number, content: string) => void>(),
    open: vi.fn<(id: number) => void>(),
    addFile: vi.fn<(name: string, content?: string) => Promise<string | null>>().mockResolvedValue(null),
    onReview: vi.fn<(messageId: number, file: SuggestedFile) => void>(),
  }
  const view = render(<Harness chat={chat} initial={files} canUseAi={canUseAi} refusal={refusal} spies={spies} />)
  const rerender = (next: Chat) =>
    view.rerender(<Harness chat={next} initial={files} canUseAi={canUseAi} refusal={refusal} spies={spies} />)
  return { spies, rerender, user: userEvent.setup() }
}

const box = () => screen.getByRole<HTMLTextAreaElement>('textbox', { name: 'Ask about your project' })
const card = (name: string) => screen.getByRole('group', { name })

describe('ChatPanel', () => {
  it('shows the conversation with the count left', () => {
    setup(
      makeChat({
        messages: [
          message({ id: 1, question: 'make the button round', say: 'Line one\nLine two' }),
          message({ id: 2, question: 'and blue', status: 'failed', say: '' }),
          message({ id: 3, question: 'add a page', status: 'pending', say: '', files: [{ name: 'a.html', content: '' }] }),
        ],
      }),
    )
    expect(screen.getByRole('heading', { name: 'AI help' })).toBeTruthy()
    expect(screen.getByText('27 left')).toBeTruthy()
    const log = screen.getByRole('log')
    expect(within(log).getByText('make the button round')).toBeTruthy()
    const say = within(log).getByText(/Line one/)
    expect(say.textContent).toBe('Line one\nLine two')
    expect(say.className).toContain('whitespace-pre-wrap')
    expect(within(log).getByText('and blue')).toBeTruthy()
    expect(within(log).getByText('The AI could not answer that. Try again in a moment.')).toBeTruthy()
    expect(within(log).getByText('add a page')).toBeTruthy()
    expect(within(log).getAllByText('You:')).toHaveLength(3)
    // A pending row never shows a card.
    expect(screen.queryByRole('group', { name: 'a.html' })).toBeNull()
    expect(screen.queryByRole('alert')).toBeNull()
  })

  it('shows no count before the server has given one', () => {
    setup(makeChat({ remaining: null }))
    expect(screen.getByRole('heading', { name: 'AI help' })).toBeTruthy()
    expect(screen.queryByText(/left/)).toBeNull()
  })

  it('explains what to do when the conversation is empty', () => {
    setup(makeChat())
    expect(
      screen.getByText('Ask for a change or an explanation. Nothing changes until you press Apply.'),
    ).toBeTruthy()
  })

  it('says the conversation is loading', () => {
    setup(makeChat({ status: 'loading', remaining: null }))
    expect(screen.getByRole('status').textContent).toContain('Loading the conversation…')
    expect(box().hasAttribute('disabled')).toBe(true)
  })

  it('says when the conversation could not be loaded and keeps the input off', () => {
    setup(makeChat({ status: 'error', remaining: null }))
    expect(screen.getByRole('alert').textContent).toContain('AI help could not be loaded. Reload the page to try again.')
    expect(box().hasAttribute('disabled')).toBe(true)
    expect(screen.getByRole('button', { name: 'Send' }).hasAttribute('disabled')).toBe(true)
  })

  it('sends on Enter, clears the input, and makes a new line on Shift+Enter', async () => {
    const chat = makeChat()
    const { user } = setup(chat)
    await user.type(box(), 'first{Shift>}{Enter}{/Shift}second')
    expect(chat.send).not.toHaveBeenCalled()
    expect(box().value).toBe('first\nsecond')
    await user.keyboard('{Enter}')
    expect(chat.send).toHaveBeenCalledWith('first\nsecond')
    expect(box().value).toBe('')
  })

  it('sends with the Send button and has a length limit', async () => {
    const chat = makeChat()
    const { user } = setup(chat)
    expect(box().getAttribute('maxLength')).toBe('2000')
    await user.type(box(), 'hello')
    await user.click(screen.getByRole('button', { name: 'Send' }))
    expect(chat.send).toHaveBeenCalledWith('hello')
  })

  it('does not send blank text', async () => {
    const chat = makeChat()
    const { user } = setup(chat)
    await user.type(box(), '   {Enter}')
    await user.click(screen.getByRole('button', { name: 'Send' }))
    expect(chat.send).not.toHaveBeenCalled()
  })

  it('ignores Enter while an input method is composing', () => {
    const chat = makeChat()
    setup(chat)
    fireEvent.change(box(), { target: { value: 'にほん' } })
    fireEvent.keyDown(box(), { key: 'Enter', isComposing: true })
    expect(chat.send).not.toHaveBeenCalled()
  })

  it('puts the text back and shows the error when a send fails', async () => {
    const chat = makeChat({ send: vi.fn<(text: string) => Promise<boolean>>().mockResolvedValue(false) })
    const { user, rerender } = setup(chat)
    await user.type(box(), 'make it blue{Enter}')
    expect(box().value).toBe('make it blue')
    rerender({ ...chat, error: 'You have used your AI help for today.' })
    expect(screen.getByRole('alert').textContent).toContain('You have used your AI help for today.')
  })

  it('disables the input while waiting and says the wait can be long once slow', () => {
    const chat = makeChat({ waiting: true, messages: [message({ id: -1, status: 'pending', say: '' })] })
    const { rerender } = setup(chat)
    expect(box().hasAttribute('disabled')).toBe(true)
    expect(screen.getByRole('button', { name: 'Send' }).hasAttribute('disabled')).toBe(true)
    expect(screen.getByRole('status').textContent).toContain('Thinking…')
    expect(screen.getByRole('status').textContent).not.toContain('This can take up to a minute.')
    rerender({ ...chat, slow: true })
    expect(screen.getByRole('status').textContent).toContain('This can take up to a minute.')
  })

  it('labels each suggested file new, changed or already in the project', () => {
    setup(
      makeChat({
        messages: [
          message({
            files: [
              { name: 'about.html', content: '<h1>' },
              { name: 'style.css', content: 'b {}' },
              { name: 'index.html', content: '<p>' },
            ],
          }),
        ],
      }),
      { files: [file(1, 'index.html', '<p>'), file(2, 'style.css', 'a {}')] },
    )
    expect(within(card('about.html')).getByText('new')).toBeTruthy()
    expect(within(card('about.html')).getByRole('button', { name: 'Apply' })).toBeTruthy()
    expect(within(card('style.css')).getByText('changed')).toBeTruthy()
    expect(within(card('style.css')).getByRole('button', { name: 'Review' })).toBeTruthy()
    expect(within(card('index.html')).getByText('Already in your project')).toBeTruthy()
    expect(within(card('index.html')).queryByRole('button')).toBeNull()
  })

  it('passes the message and file to Review', async () => {
    const suggestion = { name: 'style.css', content: 'b {}' }
    const { user, spies } = setup(makeChat({ messages: [message({ id: 7, files: [suggestion] })] }), {
      files: [file(2, 'style.css', 'a {}')],
    })
    await user.click(within(card('style.css')).getByRole('button', { name: 'Review' }))
    expect(spies.onReview).toHaveBeenCalledWith(7, suggestion)
  })

  it('applies a changed file, then Undo puts it back', async () => {
    const { user, spies } = setup(makeChat({ messages: [message({ files: [{ name: 'style.css', content: 'b {}' }] })] }), {
      files: [file(2, 'style.css', 'a {}')],
    })
    await user.click(within(card('style.css')).getByRole('button', { name: 'Apply' }))
    expect(spies.edit).toHaveBeenCalledWith(2, 'b {}')
    expect(spies.open).toHaveBeenCalledWith(2)
    expect(within(card('style.css')).getByText('Applied')).toBeTruthy()
    const undo = within(card('style.css')).getByRole('button', { name: 'Undo' })
    expect(document.activeElement).toBe(undo)
    await user.click(undo)
    expect(spies.edit).toHaveBeenLastCalledWith(2, 'a {}')
    expect(within(card('style.css')).getByText('changed')).toBeTruthy()
    expect(within(card('style.css')).getByRole('button', { name: 'Apply' })).toBeTruthy()
    expect(within(card('style.css')).queryByText('Applied')).toBeNull()
  })

  it('creates a new file with its content and says how to take it back', async () => {
    const { user, spies } = setup(makeChat({ messages: [message({ files: [{ name: 'about.html', content: '<h1>' }] })] }))
    await user.click(within(card('about.html')).getByRole('button', { name: 'Apply' }))
    expect(spies.addFile).toHaveBeenCalledWith('about.html', '<h1>')
    expect(
      within(card('about.html')).getByText('Added. Delete the file from the list if you do not want it.'),
    ).toBeTruthy()
    expect(within(card('about.html')).queryByRole('button', { name: 'Undo' })).toBeNull()
  })

  it('shows the server’s refusal on the card and does not say Applied', async () => {
    const { user } = setup(makeChat({ messages: [message({ files: [{ name: 'about.html', content: '<h1>' }] })] }), {
      refusal: 'A project can have up to 20 files.',
    })
    await user.click(within(card('about.html')).getByRole('button', { name: 'Apply' }))
    expect(within(card('about.html')).getByRole('alert').textContent).toContain('A project can have up to 20 files.')
    expect(within(card('about.html')).queryByText(/Applied|Added/)).toBeNull()
    expect(within(card('about.html')).getByRole('button', { name: 'Apply' })).toBeTruthy()
  })

  it('without AI access shows the conversation and a link to subscribe instead of the input', () => {
    setup(makeChat({ messages: [message()] }), { canUseAi: false })
    expect(screen.getByText('make the button round')).toBeTruthy()
    expect(screen.getByText('AI help is part of a subscription.')).toBeTruthy()
    expect(screen.getByRole('link', { name: 'Subscribe' }).getAttribute('href')).toBe('/subscribe')
    expect(screen.queryByRole('textbox')).toBeNull()
    expect(screen.queryByRole('button', { name: 'Send' })).toBeNull()
  })

  it('renders the model’s text and file names as text, never as HTML', () => {
    const name = '<img src=x onerror=alert(2)>.html'
    const { container } = render(
      <MemoryRouter>
        <ChatPanel
          chat={makeChat({
            messages: [message({ say: '<img src=x onerror=alert(1)>', files: [{ name, content: '<img src=x>' }] })],
          })}
          files={[]}
          suggestions={{
            stateOf: () => ({ applied: false, undoable: false, error: null }),
            apply: () => Promise.resolve(),
            undo: () => {},
          }}
          canUseAi
          onReview={() => {}}
        />
      </MemoryRouter>,
    )
    expect(screen.getByText('<img src=x onerror=alert(1)>')).toBeTruthy()
    expect(screen.getByText(name)).toBeTruthy()
    expect(container.querySelector('img')).toBeNull()
  })
})

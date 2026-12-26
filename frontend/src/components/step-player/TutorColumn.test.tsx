import { StrictMode } from 'react'
import { act, fireEvent, render as rtlRender, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { lessonCards, type LessonBlock } from './lessonCards'
import type { LessonVoice, VoiceLine } from './lessonVoice'
import StepPlayer from './StepPlayer'
import { SOUND_KEY, STILL_KEY } from './useTutorVoice'

vi.mock('../../utils/api', () => ({ api: { post: vi.fn(() => Promise.resolve()) }, apiRequest: vi.fn() }))

const avatar = vi.fn()
vi.mock('../tutor', async (original) => ({
  ...(await original<typeof import('../tutor')>()),
  TutorAvatar: (props: object) => {
    avatar(props)
    return <div data-testid="robot" />
  },
}))

// The sound itself is sayLine.test.ts's business: here a line starts, and the test ends it.
const spoken = vi.hoisted(() => ({
  lines: [] as { text: string; sound: boolean; stopped: boolean; time: number; end: () => void; block: () => void }[],
}))
vi.mock('./sayLine', () => ({
  fetchAhead: vi.fn(),
  prepareBrowserVoice: vi.fn(),
  sayLine: (line: VoiceLine, sound: boolean, on: { onEnd: () => void; onBlocked: () => void }) => {
    const entry = { text: line.text, sound, stopped: false, time: 0, end: on.onEnd, block: on.onBlocked }
    spoken.lines.push(entry)
    return {
      get time() {
        return entry.time
      },
      speaker: 'recording',
      stop: () => (entry.stopped = true),
    }
  },
}))
const last = () => spoken.lines[spoken.lines.length - 1]

const line = (when: VoiceLine['when'], text: string, marks: VoiceLine['marks'] = []): VoiceLine => ({
  when, text, marks, audio: '/a.mp3', starts: [...text].map((_, i) => i / 10), duration: text.length / 10, mouth: [0, 0],
})
const blocks: LessonBlock[] = [
  { type: 'quiz', id: 'q', value: { question: 'Which?', options: ['a', 'b'], correct_answer: 1 } },
  {
    type: 'fill_blank_code', id: 'p',
    value: { title: 'Greet', language: 'python', template: 'print({{BLANK_1}})', solutions: { '1': 'name' } },
  },
  { type: 'text', id: 't', value: 'No lines here.' },
]
const voice: LessonVoice = {
  lines: [
    { card: 'q', ...line('opens', 'Pick one of these', [{ target: 'answers', start: 12, end: 17 }]) },
    { card: 'q', ...line('right', 'Yes, b') },
    { card: 'p', ...line('opens', 'Fill it in', [{ target: 'gap', start: 5, end: 7 }]) },
    { card: 'p', ...line('right', 'You did it') },
  ],
  shared: [
    line('wrong', 'Not quite'), line('wrong', 'Not yet'),
    line('hint', 'Look here', [{ target: 'gap', start: 5, end: 9 }]), line('hint', 'It starts so'), line('hint', 'All filled'),
  ],
}

type Props = Partial<Parameters<typeof StepPlayer>[0]>
const ui = (props: Props = {}) => (
  <StepPlayer cards={lessonCards(blocks)} renderReading={() => <p>text</p>} onExit={() => {}} voice={voice} pageId={7} tutorMode="scripted" {...props} />
)
const render = (props?: Props) => rtlRender(ui(props), { wrapper: MemoryRouter })
const button = (name: string | RegExp) => screen.getByRole('button', { name })
const column = () => screen.queryByRole('complementary', { name: 'Alto, your tutor' })
const player = () => document.querySelector('.sp-player') as HTMLElement
const answer = (name: string) => {
  fireEvent.click(screen.getByRole('radio', { name: new RegExp(`^${name}`) }))
  fireEvent.click(button(/^Check/))
}

beforeAll(() => {
  const empty = () => Object.assign([], { item: () => null }) as unknown as DOMRectList
  Range.prototype.getClientRects ??= empty
  Range.prototype.getBoundingClientRect ??= () => new DOMRect()
})
beforeEach(() => {
  spoken.lines = []
  avatar.mockClear()
  window.localStorage.clear()
  // No "Checking…" pause under reduced motion.
  vi.stubGlobal('matchMedia', (media: string) => ({ matches: true, media, addEventListener() {}, removeEventListener() {} }))
})
afterEach(() => {
  vi.unstubAllGlobals()
  vi.useRealTimers()
})

describe('the talking tutor', () => {
  it('stands beside the card and introduces it', () => {
    render()
    expect(last()).toMatchObject({ text: 'Pick one of these', sound: true, stopped: false })
    expect(column()?.textContent).toContain('Pick one of these')
    expect(column()?.contains(screen.getByTestId('robot'))).toBe(true)
    expect(player().className).toContain('sp-voice-open')
  })

  it('shows all of him in the wide column, and his head in the strip and the footer', () => {
    const framing = () => (avatar.mock.lastCall?.[0] as { framing: string }).framing
    const { unmount } = render()
    expect(framing()).toBe('full')
    unmount()
    const box = vi.spyOn(Element.prototype, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, 390, 117))
    const strip = render()
    expect(framing()).toBe('bust')
    box.mockRestore()
    strip.unmount()
    render({ voice: null })
    expect(framing()).toBe('bust')
  })

  it('waves hello, points when a part lights up, and leaves a verdict its own gesture', () => {
    vi.useFakeTimers()
    const gesture = () => (avatar.mock.lastCall?.[0] as { gesture?: { name: string } }).gesture?.name
    render()
    expect(gesture()).toBe('wave')
    last().time = 1.3
    act(() => vi.advanceTimersByTime(100))
    expect(gesture()).toBe('point')
    answer('b')
    expect(gesture()).toBe('happy_hop')
    fireEvent.click(button(/^Continue/))
    expect(gesture()).toBe('nod')
  })

  it('says it once under StrictMode', () => {
    rtlRender(<StrictMode>{ui()}</StrictMode>, { wrapper: MemoryRouter })
    expect(spoken.lines.filter((said) => !said.stopped)).toHaveLength(1)
  })

  it('stays in the footer, silent, without a voice', () => {
    render({ voice: null })
    expect(column()).toBeNull()
    expect(spoken.lines).toHaveLength(0)
    expect(screen.getByTestId('robot').closest('.sp-footer')).not.toBeNull()
  })

  it('waits in his place while his lines load, then starts', () => {
    const { rerender } = render({ voice: 'loading' })
    expect(column()).not.toBeNull()
    expect(spoken.lines).toHaveLength(0)
    rerender(ui())
    expect(last().text).toBe('Pick one of these')
  })

  it('stands beside the leading cards too, full size and in silence, and talks from the first card on', () => {
    const introVideo = { title: 'Film', src: '/f.mp4', poster: '', captions: '', transcript: [] }
    render({ chapterIntro: <p>Chapter</p>, opening: <p>Welcome</p>, introVideo })
    const start = vi.spyOn(performance, 'now')
    ;[/^Continue/, /^Start/, /^Skip/].forEach((name, i) => {
      expect(column()?.contains(screen.getByTestId('robot'))).toBe(true)
      expect(avatar.mock.lastCall?.[0]).toMatchObject({ framing: 'full' })
      expect(column()?.contains(button('Hints'))).toBe(true)
      expect(screen.queryByRole('button', { name: 'Sound' })).toBeNull()
      expect(button('Hold still')).toBeTruthy()
      expect(spoken.lines).toHaveLength(0)
      start.mockReturnValue(1e6 * (i + 1)) // two presses in a row would count as one
      fireEvent.click(button(name))
    })
    start.mockRestore()
    expect(last().text).toBe('Pick one of these')
    expect(button('Sound')).toBeTruthy()
  })

  it('is gone from the finished screen', () => {
    render({ cards: lessonCards(blocks.slice(0, 1)) })
    answer('b')
    fireEvent.click(button(/^Continue/))
    expect(column()).toBeNull()
  })

  it('starts after the tour has explained the card', () => {
    const seen = { seen: ['opening' as const, 'puzzle' as const], onSeen: () => {} }
    const { rerender } = render({ tour: seen })
    expect(spoken.lines).toHaveLength(0)
    rerender(ui({ tour: { ...seen, seen: ['opening', 'puzzle', 'question'] } }))
    expect(last().text).toBe('Pick one of these')
  })

  it('does not leave the last card\'s words beside a card the tour is explaining', () => {
    const tour = { seen: ['opening' as const, 'question' as const], onSeen: () => {} }
    render({ tour })
    answer('b')
    expect(column()?.textContent).toContain('Yes, b')
    fireEvent.click(button(/^Continue/))
    expect(column()?.querySelector('.sp-said')).toBeNull()
  })

  it('has his words announced only while he cannot be heard', () => {
    render()
    const announced = () => column()?.querySelector('[aria-live="polite"]')?.textContent
    expect(announced()).toBe('')
    act(() => last().block())
    expect(announced()).toBe('Pick one of these')
    fireEvent.click(button('Hear Alto'))
    expect(announced()).toBe('')
    fireEvent.click(button('Sound'))
    answer('b')
    expect(announced()).toBe('Yes, b')
    // The open panel reads out its own words.
    fireEvent.click(button('Hints'))
    expect(column()?.querySelector('.sp-said-aloud')?.getAttribute('aria-live')).toBe('off')
  })

  it('lights up the part he is talking about, and marks the words', () => {
    vi.useFakeTimers()
    render()
    expect(player().dataset.lit).toBeUndefined()
    last().time = 1.3
    act(() => vi.advanceTimersByTime(100))
    expect(player().dataset.lit).toBe('answers')
    expect(column()?.querySelector('mark')?.textContent).toBe('these')
    act(() => last().end())
    act(() => vi.advanceTimersByTime(2000))
    expect(player().dataset.lit).toBeUndefined()
    expect(column()?.textContent).toContain('Pick one of these')
  })

  it('stops the moment the learner answers, and says why a right answer is right', () => {
    render()
    const opening = last()
    fireEvent.click(screen.getByRole('radio', { name: /^b/ }))
    expect(opening.stopped).toBe(true)
    fireEvent.click(button(/^Check/))
    expect(last().text).toBe('Yes, b')
    fireEvent.click(button(/^Continue/))
    expect(last().text).toBe('Fill it in')
  })

  it('has another kind word for each wrong answer', () => {
    render()
    answer('a')
    expect(last().text).toBe('Not quite')
    answer('a')
    expect(last().text).toBe('Not yet')
  })

  it('stops when a gap is typed in', () => {
    render({ initialIndex: 1 })
    const opening = last()
    fireEvent.input(screen.getByRole('textbox', { name: 'Blank 1 of 1' }), { target: { value: 'n' } })
    expect(opening.stopped).toBe(true)
    expect(spoken.lines).toHaveLength(1)
  })

  it.each(['scripted', 'ai'] as const)('has a line for each hint, also one that fills the gap (%s)', (tutorMode) => {
    vi.useFakeTimers()
    render({ initialIndex: 1, tutorMode })
    for (const text of ['Look here', 'It starts so', 'All filled']) {
      fireEvent.click(button(/^(Hint ·|Next hint|Show answer)/))
      expect(last()).toMatchObject({ text, stopped: false })
      if (text !== 'Look here') continue
      last().time = 0.6
      act(() => vi.advanceTimersByTime(100))
      // The gap the hint is about, not every gap.
      expect(player().dataset.lit).toBe('hinted')
    }
  })

  it('keeps his place without words on a card he has no line for', () => {
    render({ initialIndex: 2 })
    expect(spoken.lines).toHaveLength(0)
    expect(column()).not.toBeNull()
    expect(column()?.querySelector('.sp-said')).toBeNull()
    expect(button('Say it again').hasAttribute('disabled')).toBe(true)
  })

  it('waits with a play button when the browser allows no sound yet', () => {
    render()
    act(() => last().block())
    expect(column()?.textContent).toContain('Pick one of these')
    fireEvent.click(button('Hear Alto'))
    expect(spoken.lines).toHaveLength(2)
    expect(screen.queryByRole('button', { name: 'Hear Alto' })).toBeNull()
  })

  it('remembers that the sound is off, and still shows his words', () => {
    const { unmount } = render()
    expect(button('Sound').getAttribute('aria-pressed')).toBe('true')
    fireEvent.click(button('Sound'))
    expect(last().stopped).toBe(true)
    expect(window.localStorage.getItem(SOUND_KEY)).toBe('off')
    unmount()
    render()
    expect(last()).toMatchObject({ text: 'Pick one of these', sound: false })
    fireEvent.click(button('Sound'))
    expect(last()).toMatchObject({ text: 'Pick one of these', sound: true })
  })

  it('goes on moving until he is told to hold still, which is remembered', () => {
    vi.useFakeTimers()
    render()
    act(() => vi.advanceTimersByTime(20_000))
    expect(avatar.mock.lastCall?.[0]).toMatchObject({ paused: false })
    fireEvent.click(button('Hold still'))
    expect(avatar.mock.lastCall?.[0]).toMatchObject({ paused: true })
    expect(window.localStorage.getItem(STILL_KEY)).toBe('on')
  })

  it('keeps his place and his size under the open hints panel, silent, and does not start over when it closes', () => {
    render()
    fireEvent.click(button('Hints'))
    expect(last().stopped).toBe(true)
    expect(column()?.contains(screen.getByTestId('robot'))).toBe(true)
    expect(column()?.className).toContain('is-asking')
    expect(avatar.mock.lastCall?.[0]).toMatchObject({ framing: 'full' })
    answer('a')
    expect(spoken.lines).toHaveLength(1)
    fireEvent.click(button(/^Close/))
    expect(column()?.className).not.toContain('is-asking')
    expect(spoken.lines).toHaveLength(1)
  })

  it('has the chat\'s button in the wide column, and focus goes back to it', () => {
    render()
    const hints = button('Hints')
    expect(column()?.contains(hints)).toBe(true)
    expect(hints.closest('[data-tour="tutor"]')).not.toBeNull()
    expect(document.querySelectorAll('[data-tour="tutor"]')).toHaveLength(1)
    fireEvent.click(hints)
    expect(document.activeElement?.closest('.sp-chat')).not.toBeNull()
    fireEvent.click(button(/^Close/))
    expect(document.activeElement).toBe(button('Hints'))
  })

  it('leaves the chat\'s button in the footer on a narrow screen', () => {
    const box = vi.spyOn(Element.prototype, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, 390, 117))
    render()
    expect(button('Hints').closest('.sp-footer')).not.toBeNull()
    box.mockRestore()
  })

  it('has no chat button without a chat', () => {
    render({ pageId: undefined })
    expect(column()).not.toBeNull()
    expect(document.querySelector('.sp-ask-place')).toBeNull()
  })

  it('falls silent when the lesson is left or finished', () => {
    const { unmount } = render({ cards: lessonCards(blocks.slice(0, 1)) })
    answer('b')
    fireEvent.click(button(/^Continue/))
    expect(screen.getByRole('heading', { name: 'Lesson complete' })).toBeTruthy()
    expect(last()).toMatchObject({ text: 'Yes, b', stopped: true })
    expect(column()).toBeNull()
    unmount()
    const again = render()
    again.unmount()
    expect(last().stopped).toBe(true)
  })
})

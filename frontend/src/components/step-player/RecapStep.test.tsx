import { act, fireEvent, render as rtlRender, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { lessonCards, type LessonBlock } from './lessonCards'
import type { LessonVoice, VoiceLine } from './lessonVoice'
import { START_DELAY_MS } from './startDelay'
import StepPlayer from './StepPlayer'

vi.mock('../../utils/api', () => ({ api: { post: vi.fn(() => Promise.resolve()) }, apiRequest: vi.fn() }))
vi.mock('../tutor', async (original) => ({
  ...(await original<typeof import('../tutor')>()),
  TutorAvatar: () => <div data-testid="robot" />,
}))
const said = vi.hoisted(() => [] as { text: string; stopped: boolean }[])
vi.mock('./sayLine', () => ({
  fetchAhead: vi.fn(),
  prepareBrowserVoice: vi.fn(),
  sayLine: (line: VoiceLine) => {
    const entry = { text: line.text, stopped: false }
    said.push(entry)
    return { time: 0, speaker: 'recording', stop: () => (entry.stopped = true) }
  },
}))
const words = () => said.map((entry) => entry.text)

const line = (when: VoiceLine['when'], text: string): VoiceLine => ({
  when, text, marks: [], audio: '/a.mp3', starts: [], duration: 1, mouth: [0, 0],
})
const voice: LessonVoice = {
  lines: [
    { card: 'q', ...line('opens', 'Last question!') },
    { card: 'q', ...line('right', 'Well done') },
  ],
  shared: [line('wrong', 'Not yet')],
}
const quiz: LessonBlock = {
  type: 'quiz', id: 'q',
  value: { question: 'Which tag?', options: ['<b>', '<p>'], correct_answer: 1, explanation: '<p>It is p.</p>' },
}
const reading: LessonBlock = { type: 'text', id: 't', value: 'Read me.' }
const recapVideo = {
  title: 'Lesson 1 recap', src: '/r.mp4', poster: '/r.jpg', captions: '/r.vtt', transcript: ['Before.'],
  stop_at: 26.6, ending_transcript: ['The answer.'], wrong_hint: 'Look at the tags.',
}

let paused = true
let calm = false
let refuse: Error | null = null
const play = vi.fn()

type Props = Partial<Parameters<typeof StepPlayer>[0]>
const open = (props: Props = {}, cards: LessonBlock[] = [quiz]) =>
  rtlRender(
    <StepPlayer
      cards={lessonCards(cards)} renderReading={() => <p>reading</p>} onExit={() => {}} recapVideo={recapVideo} {...props}
    />,
    { wrapper: MemoryRouter },
  )
const film = () => screen.queryByLabelText<HTMLVideoElement>('Lesson 1 recap')
const button = (name: RegExp) => screen.getByRole('button', { name })
const question = () => screen.queryByText('Which tag?')
const wait = (ms: number) => act(async () => void (await vi.advanceTimersByTimeAsync(ms)))
const reach = (second: number) => {
  film()!.currentTime = second
  fireEvent.timeUpdate(film()!)
}
const skip = async () => {
  await wait(START_DELAY_MS)
  fireEvent.click(button(/^Skip to the question/))
}
const answer = (name: string) => {
  fireEvent.click(screen.getByRole('radio', { name: new RegExp(`^${name}`) }))
  fireEvent.click(button(/^Check/))
}

beforeEach(() => {
  said.length = 0
  paused = true
  calm = false
  refuse = null
  play.mockClear()
  window.localStorage.clear()
  vi.useFakeTimers()
  vi.stubGlobal('matchMedia', (media: string) => ({
    matches: calm && media.includes('reduced-motion'), media, addEventListener() {}, removeEventListener() {},
  }))
  vi.spyOn(HTMLMediaElement.prototype, 'paused', 'get').mockImplementation(() => paused)
  vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => void (paused = true))
  vi.spyOn(HTMLMediaElement.prototype, 'play').mockImplementation(function (this: HTMLMediaElement) {
    play()
    if (refuse) return Promise.reject(refuse)
    paused = false
    fireEvent.play(this)
    return Promise.resolve()
  })
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

describe('the recap', () => {
  it('plays first and gives way to the question at its stop', async () => {
    open()
    expect(play).toHaveBeenCalledTimes(1)
    expect(question()).toBeNull()
    reach(20)
    expect(question()).toBeNull()
    reach(26.6)
    expect(paused).toBe(true)
    expect(question()).toBeTruthy()
    expect(document.activeElement).toBe(question())
    expect(film()!.controls).toBe(false)
    expect(film()!.getAttribute('aria-hidden')).toBe('true')
  })

  it('stops between two time updates too', async () => {
    open()
    film()!.currentTime = 26.61
    await wait(40)
    expect(question()).toBeTruthy()
    expect(film()!.currentTime).toBe(26.6)
  })

  it('can not be dragged or played past the stop before a right answer', () => {
    open()
    film()!.currentTime = 40
    fireEvent.seeking(film()!)
    expect(film()!.currentTime).toBe(26.6)
    expect(question()).toBeTruthy()
    // A keyboard's or headset's play key still reaches a film without controls.
    void film()!.play()
    expect(paused).toBe(true)
    answer('<b>')
    film()!.currentTime = 50
    fireEvent.seeking(film()!)
    expect(film()!.currentTime).toBe(26.6)
  })

  it('leaves full screen at the stop', () => {
    const exit = vi.fn(() => Promise.resolve())
    open()
    Object.defineProperty(document, 'fullscreenElement', { value: film(), configurable: true })
    Object.defineProperty(document, 'exitFullscreen', { value: exit, configurable: true })
    reach(26.6)
    expect(exit).toHaveBeenCalledTimes(1)
    Reflect.deleteProperty(document, 'fullscreenElement')
    Reflect.deleteProperty(document, 'exitFullscreen')
  })

  it('does not pull a learner out of the tutor panel', () => {
    open({ pageId: 7, tutorMode: 'scripted' })
    fireEvent.click(button(/Hints|tutor/i))
    const inside = screen.getByRole('dialog').querySelector<HTMLElement>('button')!
    inside.focus()
    reach(26.6)
    expect(question()).toBeTruthy()
    expect(document.activeElement).toBe(inside)
  })

  it('can be skipped, but not by a double press', async () => {
    open()
    fireEvent.click(button(/^Skip to the question/))
    expect(question()).toBeNull()
    await skip()
    expect(question()).toBeTruthy()
    expect(film()!.currentTime).toBe(26.6)
  })

  it('plays its ending after a right answer, and Continue does not wait for it', async () => {
    const onFirstTry = vi.fn()
    const onComplete = vi.fn()
    open({ onFirstTry, onComplete })
    reach(26.6)
    answer('<p>')
    expect(onFirstTry).toHaveBeenCalledWith('q', true, false)
    expect(question()).toBeTruthy()
    await wait(900)
    expect(play).toHaveBeenCalledTimes(2)
    expect(question()).toBeNull()
    expect(film()!.controls).toBe(true)
    // Past the stop now, and it goes on.
    reach(30)
    expect(paused).toBe(false)
    fireEvent.click(button(/^Continue/))
    expect(onComplete).toHaveBeenCalledTimes(1)
  })

  it('keeps a keyboard learner\'s place when the ending takes the answers away', async () => {
    open()
    reach(26.6)
    fireEvent.keyDown(window, { key: '2' })
    fireEvent.keyDown(window, { key: 'Enter', ctrlKey: true })
    expect(document.activeElement).toBe(question())
    await wait(900)
    expect(question()).toBeNull()
    expect(document.activeElement).toBe(button(/^Continue/))
  })

  it('asks when a film ends before its stop, and does not play it again', async () => {
    open({ voice })
    vi.spyOn(HTMLMediaElement.prototype, 'ended', 'get').mockReturnValue(true)
    fireEvent.ended(film()!)
    expect(question()).toBeTruthy()
    answer('<p>')
    await wait(900)
    expect(play).toHaveBeenCalledTimes(1)
    expect(words()).toEqual(['Well done'])
  })

  it('gives its own hint after a wrong answer and counts the first try only', () => {
    const onFirstTry = vi.fn()
    open({ onFirstTry })
    reach(26.6)
    answer('<b>')
    expect(screen.getByText('Look at the tags. Then pick another answer.')).toBeTruthy()
    answer('<p>')
    expect(onFirstTry).toHaveBeenCalledTimes(1)
    expect(onFirstTry).toHaveBeenCalledWith('q', false, false)
  })

  it('keeps the answer out of the transcript until it is given', () => {
    open()
    expect(screen.getByText('Before.')).toBeTruthy()
    expect(screen.queryByText('The answer.')).toBeNull()
    reach(26.6)
    expect(screen.queryByText('The answer.')).toBeNull()
    answer('<p>')
    expect(screen.getByText('The answer.')).toBeTruthy()
  })

  it('listens to the digits only while the question is up', () => {
    open()
    fireEvent.keyDown(window, { key: '2' })
    reach(26.6)
    expect(screen.getAllByRole('radio', { checked: false })).toHaveLength(2)
    fireEvent.keyDown(window, { key: '2' })
    expect(screen.getByRole('radio', { checked: true }).textContent).toContain('<p>')
  })

  it('asks at once when the film can not be played', async () => {
    open()
    fireEvent.error(film()!)
    expect(film()).toBeNull()
    expect(question()).toBeTruthy()
    answer('<p>')
    await wait(900)
    expect(question()).toBeTruthy()
    expect(button(/^Continue/)).toBeTruthy()
  })

  it('waits for a press under reduced motion, and asks without the film when it is skipped', async () => {
    calm = true
    open()
    expect(play).not.toHaveBeenCalled()
    expect(button(/^Play the video/)).toBeTruthy()
    await skip()
    expect(film()).toBeNull()
    answer('<p>')
    await wait(900)
    expect(play).not.toHaveBeenCalled()
    expect(question()).toBeTruthy()
  })

  it('keeps the question when the browser refuses the ending', async () => {
    open({ voice })
    reach(26.6)
    refuse = new DOMException('no', 'NotAllowedError')
    answer('<p>')
    await wait(900)
    expect(question()).toBeTruthy()
    expect(words()).toEqual(['Well done'])
  })

  it('takes the place of the last card only, and never in a practice set', () => {
    const { unmount } = open({}, [quiz, reading])
    expect(question()).toBeTruthy()
    expect(film()).toBeNull()
    unmount()
    open({ practice: true })
    expect(question()).toBeTruthy()
    expect(film()).toBeNull()
  })

  it('plays for a learner who resumes at the last card', () => {
    open({ initialIndex: 1 }, [reading, quiz])
    reach(26.6)
    expect(question()).toBeTruthy()
  })
})

describe('the tutor beside a recap', () => {
  it('is silent during the film, leaves his opening line out, and praises after the ending', async () => {
    open({ voice })
    expect(words()).toEqual([])
    reach(26.6)
    expect(words()).toEqual([])
    answer('<b>')
    expect(words()).toEqual(['Not yet'])
    answer('<p>')
    expect(said[0]?.stopped).toBe(true)
    expect(screen.queryByText('Not yet')).toBeNull()
    await wait(900)
    expect(words()).toEqual(['Not yet'])
    fireEvent.ended(film()!)
    expect(words()).toEqual(['Not yet', 'Well done'])
  })

  it('introduces the question when the film was skipped', async () => {
    open({ voice })
    await skip()
    expect(words()).toEqual(['Last question!'])
  })

  it('introduces and praises at once when there is no film', () => {
    open({ voice })
    fireEvent.error(film()!)
    expect(words()).toEqual(['Last question!'])
    answer('<p>')
    expect(words()).toEqual(['Last question!', 'Well done'])
  })

  it('drops the praise when the learner has moved on', async () => {
    open({ voice })
    reach(26.6)
    answer('<p>')
    await wait(900)
    fireEvent.click(button(/^Continue/))
    await wait(5000)
    expect(words()).toEqual([])
  })

  it('keeps the tour back until the question is there', () => {
    open({ tour: { seen: ['opening'], onSeen: () => {} } })
    expect(screen.queryByRole('dialog')).toBeNull()
    reach(26.6)
    expect(screen.getByRole('dialog')).toBeTruthy()
  })
})

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

vi.mock('../../contexts/ThemeContext', () => ({ useTheme: () => ({ theme: 'frost', setTheme: () => {} }) }))
vi.mock('../../utils/api', () => ({ apiRequest: vi.fn() }))

import { apiRequest } from '../../utils/api'
import AIFloatingAssistant from './AIFloatingAssistant'

const reply = (body) => ({ json: async () => body })

const openAndAsk = async (question) => {
  const user = userEvent.setup()
  render(<AIFloatingAssistant exerciseContext={{ title: 'Lists', difficulty: 'beginner' }} studentCode="x = []" />)
  // The floating button is the only button until the panel opens.
  await user.click(screen.getByRole('button'))
  await user.type(screen.getByPlaceholderText('Ask me anything about programming...'), `${question}{Enter}`)
}

describe('AIFloatingAssistant', () => {
  beforeEach(() => {
    apiRequest.mockReset()
    // jsdom has no scrollIntoView; the panel calls it on every message.
    window.HTMLElement.prototype.scrollIntoView = vi.fn()
  })

  afterEach(() => {
    delete window.HTMLElement.prototype.scrollIntoView
  })

  it('sends the question as a request the API accepts and shows the answer', async () => {
    apiRequest.mockResolvedValue(reply({ success: true, response: 'A list holds items in order.' }))

    await openAndAsk('What is a list?')

    expect(await screen.findByText('A list holds items in order.')).toBeTruthy()
    const [url, options] = apiRequest.mock.calls[0]
    expect(url).toBe('/api/v1/ai-assistance/')
    expect(options.method).toBe('POST')
    const body = JSON.parse(options.body)
    expect(body.assistance_type).toBe('contextual_chat')
    expect(body.content).toBe('What is a list?')
    expect(JSON.parse(body.context).student_code).toBe('x = []')
  })

  it('shows the reason when the assistant is not available', async () => {
    apiRequest.mockResolvedValue(
      reply({ success: false, response: '', error_message: 'The AI assistant is not available right now.' })
    )

    await openAndAsk('What is a list?')

    expect(await screen.findByText('The AI assistant is not available right now.')).toBeTruthy()
  })
})

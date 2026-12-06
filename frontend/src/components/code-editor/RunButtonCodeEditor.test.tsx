import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import RunButtonCodeEditor from './RunButtonCodeEditor'
import { executeCode } from '../../utils/api'

vi.mock('../../contexts/ThemeContext', () => ({ useTheme: () => ({ theme: 'frost', setTheme: () => {} }) }))
vi.mock('@uiw/react-codemirror', () => ({
  default: ({ value }: { value: string }) => <pre data-testid="code">{value}</pre>,
}))
vi.mock('../../utils/api', () => ({ executeCode: vi.fn() }))

const run = vi.mocked(executeCode)
const CANNED = /Welcome to Python Learning Studio|Program executed successfully|demonstrates a simple example/

beforeEach(() => {
  run.mockReset()
})

describe('RunButtonCodeEditor', () => {
  it('shows authored output as expected output and runs nothing', () => {
    render(<RunButtonCodeEditor code="print('hi')" mockOutput="hi" />)

    expect(screen.queryByRole('button', { name: 'Run' })).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Show output' }))

    expect(screen.getByText('Expected output')).toBeTruthy()
    expect(screen.getByText('hi')).toBeTruthy()
    expect(run).not.toHaveBeenCalled()
  })

  it('really runs Python that has no authored output', async () => {
    run.mockResolvedValue({ output: 'real output', success: true })
    render(<RunButtonCodeEditor code={"\nprint('real output')\n"} language="Python" />)

    fireEvent.click(screen.getByRole('button', { name: 'Run' }))

    expect(await screen.findByText('real output')).toBeTruthy()
    expect(screen.getByText('Output')).toBeTruthy()
    expect(screen.getByText('Run finished')).toBeTruthy()
    expect(run).toHaveBeenCalledWith("print('real output')", 'python')
    expect(document.body.textContent).not.toMatch(CANNED)
  })

  it('shows why a run was refused', async () => {
    run.mockResolvedValue({ output: '', success: false, error: 'Please log in to run code.', status: 401 })
    render(<RunButtonCodeEditor code="print(1)" />)

    fireEvent.click(screen.getByRole('button', { name: 'Run' }))

    const message = await screen.findByText('Please log in to run code.')
    expect(message.className).toContain('text-danger')
    // Not by colour alone: the panel is titled as an error and the run is announced as failed.
    expect(screen.getByText('Error')).toBeTruthy()
    expect(screen.getByText('Run failed')).toBeTruthy()
  })

  it('shows a traceback as a failure', async () => {
    run.mockResolvedValue({ output: 'Traceback (most recent call last)\nNameError', success: false })
    render(<RunButtonCodeEditor code="oops" />)

    fireEvent.click(screen.getByRole('button', { name: 'Run' }))

    const trace = await screen.findByText(/NameError/)
    expect(trace.className).toContain('text-danger')
  })

  it('says so when the code prints nothing', async () => {
    run.mockResolvedValue({ output: '', success: true })
    render(<RunButtonCodeEditor code="x = 1" />)

    fireEvent.click(screen.getByRole('button', { name: 'Run' }))

    expect(await screen.findByText('The code ran and printed nothing.')).toBeTruthy()
  })

  it('has no button for another language or for no code', () => {
    const { rerender } = render(<RunButtonCodeEditor code="console.log(1)" language="javascript" />)
    expect(screen.queryByRole('button')).toBeNull()

    rerender(<RunButtonCodeEditor code="   " language="python" />)
    expect(screen.queryByRole('button')).toBeNull()

    // The API can send null where the props expect text.
    const missing = null as unknown as string
    rerender(<RunButtonCodeEditor code={missing} language={missing} />)
    expect(screen.queryByRole('button')).toBeNull()
  })

  it('shows an explanation only when the author wrote one, without a run', () => {
    const { rerender } = render(<RunButtonCodeEditor code="console.log(1)" language="javascript" />)
    expect(screen.queryByRole('button', { name: 'Explanation' })).toBeNull()

    rerender(<RunButtonCodeEditor code="console.log(1)" language="javascript" aiExplanation="It logs 1." />)
    fireEvent.click(screen.getByRole('button', { name: 'Explanation' }))

    expect(screen.getByText('It logs 1.')).toBeTruthy()
    expect(document.body.textContent).not.toMatch(CANNED)
  })

  it('drops the output when the code changes', async () => {
    run.mockResolvedValue({ output: 'first', success: true })
    const { rerender } = render(<RunButtonCodeEditor code="print('first')" />)
    fireEvent.click(screen.getByRole('button', { name: 'Run' }))
    await screen.findByText('first')

    rerender(<RunButtonCodeEditor code="print('second')" />)

    expect(screen.queryByText('first')).toBeNull()
  })

  it('runs Python under the other names the server accepts', async () => {
    run.mockResolvedValue({ output: 'three', success: true })
    render(<RunButtonCodeEditor code="print('three')" language="python3" />)

    fireEvent.click(screen.getByRole('button', { name: 'Run' }))

    expect(await screen.findByText('three')).toBeTruthy()
  })

  it('recovers when the run itself throws', async () => {
    run.mockRejectedValue(new Error('boom'))
    render(<RunButtonCodeEditor code="print(1)" />)

    fireEvent.click(screen.getByRole('button', { name: 'Run' }))

    expect(await screen.findByText('Your code could not be run. Please try again.')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Run' })).toBeTruthy()
  })

  it('does not start a second run while one is in progress', async () => {
    let finish: (reply: { output: string; success: boolean }) => void = () => {}
    run.mockReturnValue(new Promise(resolve => { finish = resolve }))
    render(<RunButtonCodeEditor code="print('once')" />)

    fireEvent.click(screen.getByRole('button', { name: 'Run' }))
    const busy = await screen.findByRole('button', { name: 'Running...' })
    expect(screen.getByText('Running code')).toBeTruthy()
    fireEvent.click(busy)
    finish({ output: 'once', success: true })

    expect(await screen.findByText('once')).toBeTruthy()
    expect(run).toHaveBeenCalledTimes(1)
  })

  it('ignores a reply that arrives after the code changed', async () => {
    let finish: (reply: { output: string; success: boolean }) => void = () => {}
    run.mockReturnValue(new Promise(resolve => { finish = resolve }))
    const { rerender } = render(<RunButtonCodeEditor code="print('slow')" />)
    fireEvent.click(screen.getByRole('button', { name: 'Run' }))

    rerender(<RunButtonCodeEditor code="print('other')" />)

    // The new code can be run while the old request is still out.
    run.mockResolvedValue({ output: 'other', success: true })
    fireEvent.click(screen.getByRole('button', { name: 'Run' }))
    expect(await screen.findByText('other')).toBeTruthy()

    finish({ output: 'slow', success: true })
    await waitFor(() => expect(run).toHaveBeenCalledTimes(2))
    await new Promise(resolve => setTimeout(resolve, 0))
    expect(screen.getByRole('button', { name: 'Run' })).toBeTruthy()
    expect(screen.queryByText('slow')).toBeNull()
  })
})

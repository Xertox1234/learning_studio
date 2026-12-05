import { describe, it, expect } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import ProgressiveHintPanel from './ProgressiveHintPanel'

const hint = (extra) => ({
  level: 1, type: 'conceptual', title: 'Hint', triggerTime: 60, triggerAttempts: 2, ...extra,
})

describe('ProgressiveHintPanel', () => {
  it('shows a plain hint as written', () => {
    const content = "type(5) prints <class 'int'>\nput it in {{BLANK_1}}"
    const { container } = render(
      <ProgressiveHintPanel exerciseData={{ progressiveHints: [hint({ content, plain: true })] }} />
    )
    fireEvent.click(screen.getByRole('button', { name: /Get Next Hint/ }))
    expect(container.querySelector('.hint-card p').textContent).toBe(content)
  })

  it('renders other hints as sanitised HTML', () => {
    const content = '<strong>Bold</strong><script>alert(1)</script>'
    const { container } = render(
      <ProgressiveHintPanel exerciseData={{ progressiveHints: [hint({ content })] }} />
    )
    fireEvent.click(screen.getByRole('button', { name: /Get Next Hint/ }))
    expect(container.querySelector('.hint-card strong').textContent).toBe('Bold')
    expect(container.querySelector('script')).toBeNull()
  })
})

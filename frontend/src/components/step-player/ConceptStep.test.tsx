import { describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'
import ConceptStep from './ConceptStep'
import { conceptFrameSrc } from './conceptFrame'

describe('conceptFrameSrc', () => {
  it('frames only the server frame route, with the theme in the hash', () => {
    expect(conceptFrameSrc('/concept-frame/python-names/?v=12', true)).toBe(
      '/concept-frame/python-names/?v=12#mode=studio&step=0&theme=dark',
    )
    expect(conceptFrameSrc('/concept-frame/python-names/', false)).toBe(
      '/concept-frame/python-names/#mode=studio&step=0&theme=light',
    )
    for (const bad of ['', undefined, 'https://evil.test/concept-frame/x/', '/media/x.html', '//evil.test/concept-frame/x/', 'javascript:alert(1)', '/concept-frame/../admin/']) {
      expect(conceptFrameSrc(bad, false)).toBeNull()
    }
  })
})

describe('ConceptStep', () => {
  it('shows the explainer in a frame that has scripts but not the site origin', () => {
    render(
      <ConceptStep
        value={{ title: 'Names', intro: 'Watch this.', src: '/concept-frame/names/?v=1', transcript: ['One.', 'Two.'] }}
        isDark={false}
        onNext={() => {}}
      />,
    )
    const frame = screen.getByTitle('Names: animated explainer')
    expect(frame.getAttribute('sandbox')).toBe('allow-scripts')
    expect(frame.getAttribute('src')).toBe('/concept-frame/names/?v=1#mode=studio&step=0&theme=light')
    expect(screen.getByText('Watch this.')).toBeTruthy()
    expect(screen.getByText('Read the transcript')).toBeTruthy()
    expect(screen.getAllByRole('listitem').map((li) => li.textContent)).toEqual(['One.', 'Two.'])
  })

  it('says so when the lesson is gone, and still lets the learner on', () => {
    const onNext = vi.fn()
    render(<ConceptStep value={{ title: 'Names', src: '', transcript: [] }} isDark onNext={onNext} />)
    expect(screen.queryByTitle(/animated explainer/)).toBeNull()
    expect(screen.getByRole('note').textContent).toMatch(/can't be shown/)
    expect(screen.queryByText('Read the transcript')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Continue' }))
    expect(onNext).toHaveBeenCalledOnce()
  })
})

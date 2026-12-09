import { render } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { usePageTitle } from './usePageTitle'

function Page({ title }: { title?: string | null }) {
  usePageTitle(title)
  return null
}

describe('usePageTitle', () => {
  afterEach(() => {
    document.title = ''
  })

  it('names the page, then the site', () => {
    render(<Page title="Loops, slowly" />)
    expect(document.title).toBe('Loops, slowly | Learning Studio')
  })

  it('leaves a title the server sent alone while the page loads', () => {
    document.title = 'Loops, slowly | Learning Studio'
    const { rerender } = render(<Page title={undefined} />)
    expect(document.title).toBe('Loops, slowly | Learning Studio')
    rerender(<Page title="Loops, slowly (edited)" />)
    expect(document.title).toBe('Loops, slowly (edited) | Learning Studio')
  })

  it('puts the site name back when the visitor leaves the page', () => {
    document.title = 'Loops, slowly | Learning Studio'
    const { unmount } = render(<Page title={undefined} />)
    unmount()
    expect(document.title).toBe('Learning Studio')
  })
})

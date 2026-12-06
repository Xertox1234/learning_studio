import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it } from 'vitest'
import { ThemeProvider, useTheme } from '../contexts/ThemeContext'
import ThemePicker from './ThemePicker'

function Current() {
  return <p data-testid="current">{useTheme().theme}</p>
}

function mount(signedIn: boolean) {
  localStorage.setItem('theme', 'frost')
  return render(
    <ThemeProvider>
      <ThemePicker signedIn={signedIn} />
      <Current />
    </ThemeProvider>,
  )
}

describe('ThemePicker', () => {
  afterEach(() => {
    localStorage.clear()
    document.documentElement.removeAttribute('data-theme')
    document.documentElement.classList.remove('dark')
  })

  it('is a Theme group (fieldset) with Light, Dark, Ultra Dark in order', () => {
    mount(false)
    expect(screen.getByRole('group', { name: 'Theme' })).toBeTruthy()
    const radios = screen.getAllByRole('radio')
    expect(radios.map((r) => r.getAttribute('aria-label') ?? r.closest('label')?.textContent?.trim())).toEqual([
      'Light',
      'Dark',
      'Ultra Dark',
    ])
    expect((screen.getByRole('radio', { name: 'Light' }) as HTMLInputElement).checked).toBe(true)
  })

  it('choosing Dark sets midnight', async () => {
    mount(false)
    await userEvent.click(screen.getByRole('radio', { name: 'Dark' }))
    expect(screen.getByTestId('current').textContent).toBe('midnight')
  })

  it('arrow keys move the choice', async () => {
    mount(false)
    screen.getByRole('radio', { name: 'Light' }).focus()
    await userEvent.keyboard('{ArrowRight}')
    expect((screen.getByRole('radio', { name: 'Dark' }) as HTMLInputElement).checked).toBe(true)
    expect(screen.getByTestId('current').textContent).toBe('midnight')
  })

  it('shows the profile note only when signed in', () => {
    const { unmount } = mount(false)
    expect(screen.queryByText('Saved to your profile')).toBeNull()
    unmount()
    mount(true)
    expect(screen.getByText('Saved to your profile')).toBeTruthy()
  })

  it('never shows the internal names', () => {
    const { container } = mount(true)
    const group = container.querySelector('fieldset') as HTMLElement
    expect(group.textContent).not.toMatch(/blue|frost|midnight|graphite/i)
  })
})

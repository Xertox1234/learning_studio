import { act, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { ThemeProvider, useTheme } from './ThemeContext'

function Probe() {
  const { theme, setTheme } = useTheme()
  return (
    <>
      <span data-testid="theme">{theme}</span>
      <button onClick={() => setTheme('graphite')}>graphite</button>
    </>
  )
}

describe('ThemeProvider', () => {
  afterEach(() => {
    localStorage.clear()
    document.documentElement.removeAttribute('data-theme')
    document.documentElement.classList.remove('dark')
  })

  it('maps an old saved value and applies it to <html>', () => {
    localStorage.setItem('theme', 'dark')
    render(<ThemeProvider><Probe /></ThemeProvider>)
    expect(screen.getByTestId('theme').textContent).toBe('midnight')
    expect(document.documentElement.getAttribute('data-theme')).toBe('midnight')
    expect(document.documentElement.classList.contains('dark')).toBe(true)
    expect(localStorage.getItem('theme')).toBe('midnight')
  })

  it('works without matchMedia (jsdom) and defaults to frost', () => {
    render(<ThemeProvider><Probe /></ThemeProvider>)
    expect(screen.getByTestId('theme').textContent).toBe('frost')
    expect(document.documentElement.classList.contains('dark')).toBe(false)
  })

  it('setTheme switches theme, attribute and storage', () => {
    render(<ThemeProvider><Probe /></ThemeProvider>)
    act(() => screen.getByText('graphite').click())
    expect(screen.getByTestId('theme').textContent).toBe('graphite')
    expect(document.documentElement.getAttribute('data-theme')).toBe('graphite')
    expect(localStorage.getItem('theme')).toBe('graphite')
  })

  it('useTheme throws outside the provider', () => {
    expect(() => render(<Probe />)).toThrow(/ThemeProvider/)
  })
})

import { cleanup, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, expect, it, vi } from 'vitest'
import Footer from '../components/common/Footer'
import Navbar from '../components/common/Navbar'
import { ThemeProvider } from '../contexts/ThemeContext'
import { playgroundIsOn } from './siteFeatures'

vi.mock('../contexts/AuthContext', () => ({ useAuth: () => ({ user: null, logout: vi.fn() }) }))

const switchOff = () =>
  document.head.insertAdjacentHTML('beforeend', '<meta name="learning-studio:playground" content="off" />')

afterEach(() => {
  cleanup()
  document.querySelector('meta[name="learning-studio:playground"]')?.remove()
})

const bars = () =>
  render(
    <MemoryRouter initialEntries={['/courses']}>
      <ThemeProvider>
        <Navbar />
        <Footer />
      </ThemeProvider>
    </MemoryRouter>,
  )

it('is on unless the page says otherwise', () => {
  expect(playgroundIsOn()).toBe(true)
  switchOff()
  expect(playgroundIsOn()).toBe(false)
})

it('shows the playground in the top bar and the footer', () => {
  bars()
  expect(screen.getAllByRole('link', { name: 'Playground' })).toHaveLength(2)
})

it('shows no link to it when it is off', () => {
  switchOff()
  bars()
  expect(screen.queryByRole('link', { name: 'Playground' })).toBeNull()
  expect(screen.getAllByRole('link', { name: 'Courses' }).length).toBeGreaterThan(0)
})

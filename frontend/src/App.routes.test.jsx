import { render, screen, cleanup } from '@testing-library/react'
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'

// Which routes need login is decided in App.jsx. These tests pin it down:
// guests may read Home, the course catalogue and the blog; everything else
// sends them to /login.

const auth = { isAuthenticated: false, loading: false, user: null }

vi.mock('./contexts/AuthContext', () => ({
  AuthProvider: ({ children }) => children,
  useAuth: () => auth,
}))
vi.mock('./contexts/ThemeContext', () => ({
  ThemeProvider: ({ children }) => children,
  useTheme: () => ({ theme: 'frost', setTheme: () => {} }),
}))
vi.mock('./components/common/Layout', async () => {
  const { Outlet } = await import('react-router-dom')
  return { default: () => <Outlet /> }
})
vi.mock('./forum/routes', () => ({ forumRoutes: () => null, messageRoutes: () => null }))
vi.mock('@tanstack/react-query-devtools', () => ({ ReactQueryDevtools: () => null }))

const stub = (name) => ({ default: () => <p>page:{name}</p> })
vi.mock('./pages/HomePage', () => stub('home'))
vi.mock('./pages/LoginPage', () => stub('login'))
vi.mock('./pages/RegisterPage', () => stub('register'))
vi.mock('./pages/TestPage', () => stub('test'))
vi.mock('./pages/WagtailCoursesPage', () => stub('courses'))
vi.mock('./pages/WagtailCourseDetailPage', () => stub('course'))
vi.mock('./pages/WagtailLessonPage', () => stub('lesson'))
vi.mock('./pages/BlogPage', () => stub('blog'))
vi.mock('./pages/BlogPostPage', () => stub('post'))
vi.mock('./pages/WagtailExerciseListPage', () => stub('exercises'))
vi.mock('./pages/WagtailExercisePage', () => stub('exercise'))
vi.mock('./pages/StepBasedExercisePage', () => stub('step'))
vi.mock('./pages/WagtailPlaygroundPage', () => stub('playground'))
vi.mock('./pages/CodePlaygroundPage', () => stub('playground-legacy'))
vi.mock('./pages/CodeMirrorDemoPage', () => stub('cm'))
vi.mock('./pages/MinimalInteractiveDemo', () => stub('minimal'))
vi.mock('./pages/DashboardPage', () => stub('dashboard'))
vi.mock('./pages/PracticePage', () => stub('practice'))
vi.mock('./pages/account/AccountPage', () => stub('account'))
vi.mock('./pages/account/ConfirmEmailPage', () => stub('confirm-email'))
vi.mock('./projects/ProjectsPage', () => stub('projects'))
vi.mock('./projects/WorkspacePage', () => stub('workspace'))

const { default: App } = await import('./App')

function visit(path) {
  window.history.pushState({}, '', path)
  render(<App />)
}

describe('route access', () => {
  beforeEach(() => {
    auth.isAuthenticated = false
  })
  afterEach(cleanup)

  it.each([
    ['/', 'home'],
    ['/courses', 'courses'],
    ['/courses/python-basics', 'course'],
    ['/blog', 'blog'],
    ['/blog/some-post', 'post'],
  ])('lets a guest read %s', async (path, page) => {
    visit(path)
    expect(await screen.findByText(`page:${page}`)).toBeTruthy()
  })

  it.each([
    '/courses/python-basics/lessons/lists',
    '/exercises',
    '/exercises/some-exercise',
    '/step-exercises/some-exercise',
    '/playground',
    '/dashboard',
    '/practice',
    '/account',
    '/account/confirm-email?token=x',
    '/projects',
    '/projects/7',
  ])('sends a guest from %s to log in', async (path) => {
    visit(path)
    expect(await screen.findByText('page:login')).toBeTruthy()
  })

  it('lets a member open member-only pages', async () => {
    auth.isAuthenticated = true
    visit('/dashboard')
    expect(await screen.findByText('page:dashboard')).toBeTruthy()
  })

  it('lets a member open My projects', async () => {
    auth.isAuthenticated = true
    visit('/projects')
    expect(await screen.findByText('page:projects')).toBeTruthy()
  })

  it.each(['/playground', '/playground-legacy', '/codemirror-demo', '/minimal-code-demo', '/projects', '/projects/7'])(
    'sends a member from %s to the courses where the playground is switched off',
    async (path) => {
      document.head.insertAdjacentHTML('beforeend', '<meta name="learning-studio:playground" content="off" />')
      try {
        auth.isAuthenticated = true
        visit(path)
        expect(await screen.findByText('page:courses')).toBeTruthy()
      } finally {
        document.querySelector('meta[name="learning-studio:playground"]')?.remove()
      }
    },
  )

  it('lets a member open a project workspace', async () => {
    auth.isAuthenticated = true
    visit('/projects/7')
    expect(await screen.findByText('page:workspace')).toBeTruthy()
  })
})

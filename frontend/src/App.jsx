import React from 'react'
import { BrowserRouter, Navigate, Routes, Route, Outlet } from 'react-router-dom'
import { useState, useEffect } from 'react'
import Layout from './components/common/Layout'
import { lazyPage } from './utils/lazyPage'
import { playgroundIsOn } from './utils/siteFeatures'
import PageLoading from './components/common/PageLoading'
import ProtectedRoute from './components/auth/ProtectedRoute'
import { forumRoutes, messageRoutes } from './forum/routes'
import ErrorBoundary from './components/common/ErrorBoundary'
import HomePage from './pages/HomePage'
import LoginPage from './pages/LoginPage'
import RegisterPage from './pages/RegisterPage'

import { ThemeProvider } from './contexts/ThemeContext'
import { AuthProvider } from './contexts/AuthContext'
import ThemeProfileSync from './theme/ThemeProfileSync'
import { Toaster } from 'react-hot-toast'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { ReactQueryDevtools } from '@tanstack/react-query-devtools'

// Pages load when they are opened, so that a first visit does not download the
// code editors and the lesson player. The home, sign-in and sign-up pages are
// where people arrive, so those come with the app.
const WagtailPlaygroundPage = lazyPage(() => import('./pages/WagtailPlaygroundPage'))
const CodePlaygroundPage = lazyPage(() => import('./pages/CodePlaygroundPage'))
const DashboardPage = lazyPage(() => import('./pages/DashboardPage'))
const PracticePage = lazyPage(() => import('./pages/PracticePage'))
const AccountPage = lazyPage(() => import('./pages/account/AccountPage'))
const ConfirmEmailPage = lazyPage(() => import('./pages/account/ConfirmEmailPage'))
const ProjectsPage = lazyPage(() => import('./projects/ProjectsPage'))
const WorkspacePage = lazyPage(() => import('./projects/WorkspacePage'))
const BlogPage = lazyPage(() => import('./pages/BlogPage'))
const BlogPostPage = lazyPage(() => import('./pages/BlogPostPage'))
const LegalPage = lazyPage(() => import('./pages/legal/LegalPage'))
const WagtailCoursesPage = lazyPage(() => import('./pages/WagtailCoursesPage'))
const WagtailCourseDetailPage = lazyPage(() => import('./pages/WagtailCourseDetailPage'))
const CourseWelcomePage = lazyPage(() => import('./pages/CourseWelcomePage'))
const WagtailLessonPage = lazyPage(() => import('./pages/WagtailLessonPage'))
const WagtailExerciseListPage = lazyPage(() => import('./pages/WagtailExerciseListPage'))
const WagtailExercisePage = lazyPage(() => import('./pages/WagtailExercisePage'))
const StepBasedExercisePage = lazyPage(() => import('./pages/StepBasedExercisePage'))
const CodeMirrorDemoPage = lazyPage(() => import('./pages/CodeMirrorDemoPage'))
const MinimalInteractiveDemo = lazyPage(() => import('./pages/MinimalInteractiveDemo'))
const TestPage = lazyPage(() => import('./pages/TestPage'))
const SubscribePage = lazyPage(() => import('./pages/SubscribePage'))
const SubscribeDonePage = lazyPage(() => import('./pages/SubscribeDonePage'))
const TutorAvatarDemoPage = lazyPage(() => import('./pages/TutorAvatarDemoPage'))

// Create a client
const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      refetchOnWindowFocus: false,
      retry: 1,
      staleTime: 5 * 60 * 1000, // 5 minutes default
      gcTime: 10 * 60 * 1000, // 10 minutes garbage collection
    },
  },
})

/** Pages the live site can switch off: without them the visitor goes to the courses. */
function PlaygroundOnly({ children }) {
  return playgroundIsOn() ? children : <Navigate to="/courses" replace />
}

function App() {
  return (
    <ErrorBoundary
      title="Application Error"
      message="Something went wrong with the Learning Studio application."
      showDetails={true}
    >
      <QueryClientProvider client={queryClient}>
        <BrowserRouter>
          <ThemeProvider>
            <AuthProvider>
              <ThemeProfileSync />
            <Toaster
              position="top-right"
              toastOptions={{
                duration: 4000,
                style: {
                  background: 'var(--t-panel-raised)',
                  color: 'var(--t-text-strong)',
                  border: '1px solid var(--t-edge-strong)',
                },
                success: {
                  duration: 3000,
                  iconTheme: {
                    primary: 'var(--t-ok)',
                    secondary: 'var(--t-panel-raised)',
                  },
                },
                error: {
                  duration: 5000,
                  iconTheme: {
                    primary: 'var(--t-warn)',
                    secondary: 'var(--t-panel-raised)',
                  },
                },
              }}
            />
            {/* For the full-screen pages; Layout has its own, which keeps the site bar in place. */}
            <React.Suspense fallback={<PageLoading />}>
            <Routes>
              {/* Public routes */}
              <Route path="/login" element={<LoginPage />} />
              <Route path="/register" element={<RegisterPage />} />
              <Route path="/test" element={<TestPage />} />
              
              {/* A lesson fills the screen: no site header or footer. Signed-in members only. */}
              <Route
                path="/courses/:courseSlug/lessons/:lessonSlug"
                element={
                  <ProtectedRoute>
                    <WagtailLessonPage />
                  </ProtectedRoute>
                }
              />

              {/* So does a practice set. */}
              <Route
                path="/practice"
                element={
                  <ProtectedRoute>
                    <PracticePage />
                  </ProtectedRoute>
                }
              />

              {/* So does the welcome a new learner sees before a course's first lesson. */}
              <Route
                path="/courses/:courseSlug/welcome"
                element={
                  <ProtectedRoute>
                    <CourseWelcomePage />
                  </ProtectedRoute>
                }
              />

              {/* The project workspace is full screen too. Signed-in members only. */}
              <Route
                path="/projects/:id"
                element={
                  <ProtectedRoute>
                    <PlaygroundOnly><WorkspacePage /></PlaygroundOnly>
                  </ProtectedRoute>
                }
              />

              <Route path="/" element={<Layout />}>
                {/* Anyone may read these: the home page, the course catalogue and the blog.
                    Their API views are AllowAny; enrolling still needs login. */}
                <Route index element={<HomePage />} />
                <Route path="courses" element={<WagtailCoursesPage />} />
                <Route path="courses/:courseSlug" element={<WagtailCourseDetailPage />} />
                <Route path="blog" element={<BlogPage />} />
                <Route path="blog/:slug" element={<BlogPostPage />} />
                <Route path="privacy" element={<LegalPage doc="privacy" />} />
                <Route path="terms" element={<LegalPage doc="terms" />} />
                <Route
                  path="tutor-demo"
                  element={<TutorAvatarDemoPage />}
                />

                {/* Signed-in members only: exercises, the playground, the dashboard and the account */}
                <Route element={<ProtectedRoute insideLayout><Outlet /></ProtectedRoute>}>
                  <Route path="exercises" element={<WagtailExerciseListPage />} />
                  <Route path="exercises/:exerciseSlug" element={<WagtailExercisePage />} />
                  <Route path="step-exercises/:exerciseSlug" element={<StepBasedExercisePage />} />
                  <Route element={<PlaygroundOnly><Outlet /></PlaygroundOnly>}>
                    <Route path="playground" element={<WagtailPlaygroundPage />} />
                    <Route path="playground-legacy" element={<CodePlaygroundPage />} />
                    <Route path="codemirror-demo" element={<CodeMirrorDemoPage />} />
                    <Route path="minimal-code-demo" element={<MinimalInteractiveDemo />} />
                    <Route path="projects" element={<ProjectsPage />} />
                  </Route>
                  <Route path="dashboard" element={<DashboardPage />} />
                  <Route path="account" element={<AccountPage />} />
                  <Route path="account/confirm-email" element={<ConfirmEmailPage />} />
                  <Route path="subscribe" element={<SubscribePage />} />
                  <Route path="subscribe/done" element={<SubscribeDonePage />} />
                </Route>
              </Route>

              {/* Forum: anyone may read. Not inside the ProtectedRoute above. */}
              <Route path="/forum" element={<Layout />}>
                {forumRoutes((page) => <ProtectedRoute insideLayout>{page}</ProtectedRoute>)}
              </Route>

              {/* Direct messages: signed-in members only */}
              <Route path="/messages" element={
                <ProtectedRoute>
                  <Layout />
                </ProtectedRoute>
              }>
                {messageRoutes()}
              </Route>
            </Routes>
            </React.Suspense>
          </AuthProvider>
        </ThemeProvider>
        {import.meta.env.DEV && (
          <ReactQueryDevtools initialIsOpen={false} />
        )}
      </BrowserRouter>
      </QueryClientProvider>
    </ErrorBoundary>
  )
}

export default App
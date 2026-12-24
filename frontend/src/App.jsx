import React from 'react'
import { BrowserRouter, Routes, Route, Outlet } from 'react-router-dom'
import { useState, useEffect } from 'react'
import Layout from './components/common/Layout'
import ProtectedRoute from './components/auth/ProtectedRoute'
import { forumRoutes, messageRoutes } from './forum/routes'
import ErrorBoundary from './components/common/ErrorBoundary'
import HomePage from './pages/HomePage'
import CodePlaygroundPage from './pages/CodePlaygroundPage'
import WagtailPlaygroundPage from './pages/WagtailPlaygroundPage'
import DashboardPage from './pages/DashboardPage'
import ProjectsPage from './projects/ProjectsPage'
import WorkspacePage from './projects/WorkspacePage'
import LoginPage from './pages/LoginPage'
import RegisterPage from './pages/RegisterPage'
import BlogPage from './pages/BlogPage'
import BlogPostPage from './pages/BlogPostPage'
import LegalPage from './pages/legal/LegalPage'
import WagtailCoursesPage from './pages/WagtailCoursesPage'
import WagtailCourseDetailPage from './pages/WagtailCourseDetailPage'
import CourseWelcomePage from './pages/CourseWelcomePage'
import WagtailLessonPage from './pages/WagtailLessonPage'
import WagtailExerciseListPage from './pages/WagtailExerciseListPage'
import WagtailExercisePage from './pages/WagtailExercisePage'
import StepBasedExercisePage from './pages/StepBasedExercisePage'
import CodeMirrorDemoPage from './pages/CodeMirrorDemoPage'
import MinimalInteractiveDemo from './pages/MinimalInteractiveDemo'
import TestPage from './pages/TestPage'
import SubscribePage from './pages/SubscribePage'
import SubscribeDonePage from './pages/SubscribeDonePage'

// The robot's test bench loads on demand, so three.js stays out of the main bundle.
const TutorAvatarDemoPage = React.lazy(() => import('./pages/TutorAvatarDemoPage'))
import { ThemeProvider } from './contexts/ThemeContext'
import { AuthProvider } from './contexts/AuthContext'
import ThemeProfileSync from './theme/ThemeProfileSync'
import { Toaster } from 'react-hot-toast'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { ReactQueryDevtools } from '@tanstack/react-query-devtools'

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
                    <WorkspacePage />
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
                  element={
                    <React.Suspense fallback={null}>
                      <TutorAvatarDemoPage />
                    </React.Suspense>
                  }
                />

                {/* Signed-in members only: exercises, the playground and the dashboard */}
                <Route element={<ProtectedRoute insideLayout><Outlet /></ProtectedRoute>}>
                  <Route path="exercises" element={<WagtailExerciseListPage />} />
                  <Route path="exercises/:exerciseSlug" element={<WagtailExercisePage />} />
                  <Route path="step-exercises/:exerciseSlug" element={<StepBasedExercisePage />} />
                  <Route path="playground" element={<WagtailPlaygroundPage />} />
                  <Route path="playground-legacy" element={<CodePlaygroundPage />} />
                  <Route path="codemirror-demo" element={<CodeMirrorDemoPage />} />
                  <Route path="minimal-code-demo" element={<MinimalInteractiveDemo />} />
                  <Route path="dashboard" element={<DashboardPage />} />
                  <Route path="projects" element={<ProjectsPage />} />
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
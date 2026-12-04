/* eslint-disable react-refresh/only-export-components -- a route table, not a component module */
/**
 * The forum's routes, for App.jsx to mount.
 *
 * Reading is public; starting a thread and direct messages need a login.
 * Pages are loaded on demand so the editor (TipTap) is not part of the first
 * download for visitors who never open the forum.
 */
import { lazy, type ReactNode } from 'react';
import { Route } from 'react-router-dom';
import ForumLayout from './ForumLayout';

const CategoryListPage = lazy(() => import('./pages/forum/CategoryListPage'));
const ThreadListPage = lazy(() => import('./pages/forum/ThreadListPage'));
const ThreadDetailPage = lazy(() => import('./pages/forum/ThreadDetailPage'));
const NewThreadPage = lazy(() => import('./pages/forum/NewThreadPage'));
const SearchPage = lazy(() => import('./pages/forum/SearchPage'));
const UserProfilePage = lazy(() => import('./pages/forum/UserProfilePage'));
const MessagesPage = lazy(() => import('./pages/forum/MessagesPage'));
const ConversationPage = lazy(() => import('./pages/forum/ConversationPage'));

type Guard = (page: ReactNode) => ReactNode;

/**
 * Routes under `/forum`. `requireLogin` wraps a page in the app's own
 * ProtectedRoute. The fixed paths (`search`, `new-thread`, `users/...`) win
 * over `:categorySlug` because React Router ranks static segments first.
 */
export function forumRoutes(requireLogin: Guard) {
  return (
    <Route element={<ForumLayout />}>
      <Route index element={<CategoryListPage />} />
      <Route path="search" element={<SearchPage />} />
      <Route path="users/:username" element={<UserProfilePage />} />
      <Route path="new-thread" element={requireLogin(<NewThreadPage />)} />
      <Route path=":categorySlug" element={<ThreadListPage />} />
      <Route path=":categorySlug/:threadSlug" element={<ThreadDetailPage />} />
    </Route>
  );
}

/** Routes under `/messages`; the caller puts all of them behind a login. */
export function messageRoutes() {
  return (
    <Route element={<ForumLayout />}>
      <Route index element={<MessagesPage />} />
      <Route path="group/:id" element={<ConversationPage />} />
      <Route path=":username" element={<ConversationPage />} />
    </Route>
  );
}

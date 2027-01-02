import 'package:flutter/foundation.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:riverpod_annotation/riverpod_annotation.dart';

import '../../core/theme/theme_preview_screen.dart';
import '../../features/splash/splash_screen.dart';
import '../../shared/root_navigator.dart';
import '../../features/inbox/inbox_screen.dart';
import '../../features/practice/practice_screen.dart';
import '../../features/practice/models/play.dart';
import '../../features/practice/screens/practice_set_screen.dart';
import '../../features/practice/screens/round_screen.dart';
import '../../features/auth/login_screen.dart';
import '../../features/auth/register_screen.dart';
import '../../features/profile/profile_screen.dart';
import '../../features/settings/settings_screen.dart';
import '../../features/forum/forum_screen.dart';
import '../../features/forum/screens/forum_bookmarks_screen.dart';
import '../../features/forum/screens/forum_my_images_screen.dart';
import '../../features/forum/screens/forum_topics_screen.dart';
import '../../features/forum/screens/forum_unlock_screen.dart';
import '../../features/forum/screens/forum_thread_screen.dart';
import '../../features/forum/screens/forum_composer_screen.dart';
import '../../features/forum/screens/forum_conversation_screen.dart';
import '../../features/forum/screens/forum_conversations_screen.dart';
import '../../features/forum/screens/forum_new_group_screen.dart';
import '../../features/forum/screens/forum_notifications_screen.dart';
import '../../features/forum/screens/forum_search_screen.dart';
import '../../features/forum/screens/forum_user_profile_screen.dart';

import '../../services/auth_service.dart';
import '../../shared/widgets/page_column.dart';
import 'error_screen.dart';
import 'main_shell.dart';

part 'app_router.g.dart';

/// App route paths
abstract class AppRoutes {
  static const splash = '/';

  // The three tabs.
  static const practice = '/practice';
  static const forum = '/forum';
  static const inbox = '/inbox';

  // One set of questions, over the tabs.
  static const practiceSet = '/practice/set';
  // A round of puzzles or a session, over the tabs. Its `extra` is a [PlayStart].
  static const practiceRound = '/practice/round';

  static const settings = '/settings';
  // Auth routes. The redirect below bounces an already-authenticated user off
  // both.
  static const login = '/login';
  static const register = '/register';
  // Opened from the avatar on Practice. Not auth-only: signed out it is where
  // you sign in.
  static const profile = '/profile';
  // Auth-only: the notifications feed is the caller's own, and the backend
  // answers an anonymous request with a 401, which the screen could only show
  // as an error.
  static const forumNotifications = '/forum/notifications';
  // Auth-only for the same reason: the messages, and every thread under them,
  // are the caller's own.
  static const forumMessages = '/forum/messages';
  // Auth-only, same reason: group threads live under their own prefix so
  // `/forum/messages/:username` can never swallow `new` or a numeric id as
  // a member name.
  static const forumGroups = '/forum/groups';
  static const forumNewGroup = '/forum/groups/new';
  // Auth-only: the bookmarks list is the caller's own.
  static const forumBookmarks = '/forum/bookmarks';
  // Auth-only: the caller's own forum photo library.
  static const forumMyImages = '/forum/my-photos';
}

// Pages that need an account. AppRoutes.inbox is deliberately absent: it is a
// tab, and redirecting out of a tab's root desyncs StatefulShellRoute's branch
// index. InboxScreen shows its own sign-in prompt instead.
const _protectedRoutes = {
  AppRoutes.forumNotifications,
  AppRoutes.forumMessages,
  AppRoutes.forumBookmarks,
  AppRoutes.forumMyImages,
};
// Parameterised protected routes (`/forum/messages/:username`) can't be
// matched by the exact-path set above; guard them by prefix.
const _protectedPrefixes = {AppRoutes.forumMessages, AppRoutes.forumGroups};

/// Whether the router sends a signed-out visitor from [path] to sign-in.
bool isProtectedPath(String path) =>
    _protectedRoutes.contains(path) ||
    _protectedPrefixes.any((p) => path.startsWith('$p/'));

/// Router provider for the app
@riverpod
GoRouter appRouter(Ref ref) {
  // Re-run redirects when auth status flips without rebuilding the whole router.
  // Watching the auth provider here would recreate GoRouter on every auth change
  // and discard navigation state; refreshListenable keeps the instance stable.
  final authChanged = ValueNotifier<int>(0);
  ref.listen(
    authServiceProvider.select((state) => state.isAuthenticated),
    (_, _) => authChanged.value++,
  );
  ref.onDispose(authChanged.dispose);

  // Auth routes that authenticated users should not see
  const authOnlyRoutes = {AppRoutes.login, AppRoutes.register};

  return GoRouter(
    navigatorKey: rootNavigatorKey,
    initialLocation: AppRoutes.splash,
    debugLogDiagnostics: kDebugMode,
    refreshListenable: authChanged,
    redirect: (context, state) {
      final isAuthenticated = ref.read(authServiceProvider).isAuthenticated;
      final location = state.uri.path;

      // Redirect unauthenticated users away from protected routes
      if (!isAuthenticated && isProtectedPath(location)) {
        return AppRoutes.login;
      }

      // Redirect authenticated users away from login/register. This has to
      // agree with `dismissAfterAuth`, which handles the pushed case the
      // redirect cannot see.
      if (isAuthenticated && authOnlyRoutes.contains(location)) {
        return AppRoutes.practice;
      }

      return null; // No redirect
    },
    routes: [
      GoRoute(
        path: AppRoutes.splash,
        name: 'splash',
        pageBuilder: (context, state) => _buildPageWithTransition(
          context: context,
          state: state,
          // Its own ground runs to the edges, with the mark in the middle.
          fillsScreen: true,
          child: const SplashScreen(),
        ),
      ),
      // The three tabs. Branch ORDER is index-aligned with
      // MainShell.destinations: goBranch() addresses branches by position, so
      // reordering one without the other silently swaps two tabs.
      //
      // Only the tabs' own pages are inside the shell. Every other page is on
      // the root navigator and covers the tab bar, as in the mockups. That also
      // lets any page open any other: pushing a page that is inside the shell
      // on top of one that covers it would show the shell twice, and crash.
      StatefulShellRoute.indexedStack(
        builder: (context, state, navigationShell) =>
            MainShell(navigationShell: navigationShell),
        branches: [
          StatefulShellBranch(
            routes: [
              GoRoute(
                path: AppRoutes.practice,
                name: 'practice',
                pageBuilder: (context, state) => _buildPageWithTransition(
                  context: context,
                  state: state,
                  child: const PracticeScreen(),
                ),
                routes: [
                  GoRoute(
                    path: 'set',
                    name: 'practiceSet',
                    parentNavigatorKey: rootNavigatorKey,
                    pageBuilder: (context, state) => _buildPageWithTransition(
                      context: context,
                      state: state,
                      child: const PracticeSetScreen(),
                    ),
                  ),
                  GoRoute(
                    path: 'round',
                    name: 'practiceRound',
                    parentNavigatorKey: rootNavigatorKey,
                    // Only the tab can start one.
                    redirect: (context, state) =>
                        state.extra is PlayStart ? null : AppRoutes.practice,
                    pageBuilder: (context, state) => _buildPageWithTransition(
                      context: context,
                      state: state,
                      // A session fills the screen, so the round keeps its
                      // other pages to the column itself.
                      fillsScreen: true,
                      child: RoundScreen(start: state.extra! as PlayStart),
                    ),
                  ),
                ],
              ),
            ],
          ),
          // The forum's pages are children of its tab, so that opening one by its
          // address still leaves the forum behind Back.
          StatefulShellBranch(
            routes: [
              GoRoute(
                path: AppRoutes.forum,
                name: 'forum',
                pageBuilder: (context, state) => _buildPageWithTransition(
                  context: context,
                  state: state,
                  child: const ForumScreen(),
                ),
                routes: [
                  // A password forum's unlock; `extra` is the forum's
                  // title. Declared before its `/forum/boards/:slug` sibling. A
                  // guest who arrives here gets the screen's sign-in prompt.
                  GoRoute(
                    path: 'boards/:slug/unlock',
                    name: 'forumUnlock',
                    parentNavigatorKey: rootNavigatorKey,
                    pageBuilder: (context, state) => _buildPageWithTransition(
                      context: context,
                      state: state,
                      child: ForumUnlockScreen(
                        boardSlug: state.pathParameters['slug'] ?? '',
                        boardTitle: state.extra is String
                            ? state.extra as String
                            : null,
                      ),
                    ),
                  ),
                  GoRoute(
                    path: 'boards/:slug',
                    name: 'forumBoard',
                    parentNavigatorKey: rootNavigatorKey,
                    pageBuilder: (context, state) => _buildPageWithTransition(
                      context: context,
                      state: state,
                      child: ForumTopicsScreen(
                        boardSlug: state.pathParameters['slug'] ?? '',
                        boardTitle: state.extra is String
                            ? state.extra as String
                            : null,
                      ),
                    ),
                  ),
                  GoRoute(
                    path: 'topics/:id',
                    name: 'forumTopic',
                    parentNavigatorKey: rootNavigatorKey,
                    pageBuilder: (context, state) => _buildPageWithTransition(
                      context: context,
                      state: state,
                      child: ForumThreadScreen(
                        topicId:
                            int.tryParse(state.pathParameters['id'] ?? '') ?? 0,
                        initialTitle: state.extra is String
                            ? state.extra as String
                            : null,
                        highlightPostId: int.tryParse(
                          state.uri.queryParameters['postId'] ?? '',
                        ),
                      ),
                    ),
                  ),
                  GoRoute(
                    path: 'compose',
                    name: 'forumCompose',
                    parentNavigatorKey: rootNavigatorKey,
                    pageBuilder: (context, state) {
                      final args = state.extra;
                      return _buildPageWithTransition(
                        context: context,
                        state: state,
                        child: args is ForumComposeArgs
                            ? ForumComposerScreen(args: args)
                            : ErrorScreen(
                                error: Exception('Missing composer arguments'),
                              ),
                      );
                    },
                  ),
                  GoRoute(
                    path: 'notifications',
                    name: 'forumNotifications',
                    parentNavigatorKey: rootNavigatorKey,
                    pageBuilder: (context, state) => _buildPageWithTransition(
                      context: context,
                      state: state,
                      child: const ForumNotificationsScreen(),
                    ),
                  ),
                  GoRoute(
                    path: 'messages',
                    name: 'forumMessages',
                    parentNavigatorKey: rootNavigatorKey,
                    pageBuilder: (context, state) => _buildPageWithTransition(
                      context: context,
                      state: state,
                      child: const ForumConversationsScreen(),
                    ),
                  ),
                  GoRoute(
                    path: 'bookmarks',
                    name: 'forumBookmarks',
                    parentNavigatorKey: rootNavigatorKey,
                    pageBuilder: (context, state) => _buildPageWithTransition(
                      context: context,
                      state: state,
                      child: const ForumBookmarksScreen(),
                    ),
                  ),
                  GoRoute(
                    path: 'messages/:username',
                    name: 'forumConversation',
                    parentNavigatorKey: rootNavigatorKey,
                    pageBuilder: (context, state) => _buildPageWithTransition(
                      context: context,
                      state: state,
                      child: ForumConversationScreen(
                        username: state.pathParameters['username'] ?? '',
                      ),
                    ),
                  ),
                  // Declared BEFORE the `:id` route: go_router takes the first match, and
                  // `:id` would otherwise capture the literal `new`.
                  GoRoute(
                    path: 'groups/new',
                    name: 'forumNewGroup',
                    parentNavigatorKey: rootNavigatorKey,
                    pageBuilder: (context, state) => _buildPageWithTransition(
                      context: context,
                      state: state,
                      child: const ForumNewGroupScreen(),
                    ),
                  ),
                  GoRoute(
                    path: 'groups/:id',
                    name: 'forumGroupConversation',
                    parentNavigatorKey: rootNavigatorKey,
                    pageBuilder: (context, state) => _buildPageWithTransition(
                      context: context,
                      state: state,
                      child: ForumConversationScreen(
                        conversationId:
                            int.tryParse(state.pathParameters['id'] ?? '') ?? 0,
                      ),
                    ),
                  ),
                  GoRoute(
                    path: 'search',
                    name: 'forumSearch',
                    parentNavigatorKey: rootNavigatorKey,
                    pageBuilder: (context, state) => _buildPageWithTransition(
                      context: context,
                      state: state,
                      child: const ForumSearchScreen(),
                    ),
                  ),
                  // Not protected: the backend shows a public profile to anyone.
                  GoRoute(
                    path: 'users/:username',
                    name: 'forumUserProfile',
                    parentNavigatorKey: rootNavigatorKey,
                    pageBuilder: (context, state) => _buildPageWithTransition(
                      context: context,
                      state: state,
                      child: ForumUserProfileScreen(
                        username: state.pathParameters['username'] ?? '',
                      ),
                    ),
                  ),
                  GoRoute(
                    path: 'my-photos',
                    name: 'forumMyImages',
                    parentNavigatorKey: rootNavigatorKey,
                    pageBuilder: (context, state) => _buildPageWithTransition(
                      context: context,
                      state: state,
                      child: const ForumMyImagesScreen(),
                    ),
                  ),
                ],
              ),
            ],
          ),
          StatefulShellBranch(
            routes: [
              GoRoute(
                path: AppRoutes.inbox,
                name: 'inbox',
                pageBuilder: (context, state) => _buildPageWithTransition(
                  context: context,
                  state: state,
                  child: const InboxScreen(),
                ),
              ),
            ],
          ),
        ],
      ),
      GoRoute(
        path: AppRoutes.profile,
        name: 'profile',
        pageBuilder: (context, state) => _buildPageWithTransition(
          context: context,
          state: state,
          child: const ProfileScreen(),
        ),
      ),
      GoRoute(
        path: AppRoutes.settings,
        name: 'settings',
        pageBuilder: (context, state) => _buildPageWithTransition(
          context: context,
          state: state,
          child: const SettingsScreen(),
        ),
      ),
      GoRoute(
        path: AppRoutes.login,
        name: 'login',
        pageBuilder: (context, state) => _buildPageWithTransition(
          context: context,
          state: state,
          child: const LoginScreen(),
        ),
      ),
      GoRoute(
        path: AppRoutes.register,
        name: 'register',
        pageBuilder: (context, state) => _buildPageWithTransition(
          context: context,
          state: state,
          child: const RegisterScreen(),
        ),
      ),
      if (kDebugMode)
        GoRoute(
          path: ThemePreviewScreen.routePath,
          builder: (context, state) => const ThemePreviewScreen(),
        ),
    ],
    errorBuilder: (context, state) =>
        PageColumn(child: ErrorScreen(error: state.error)),
  );
}

/// Build page with fade transition.
///
/// The fade length here is coupled to `test/routing/navigation_shell_test.dart`,
/// which pumps past it (`_settle`) to see the shell mount. Lengthen the
/// transition beyond that and those tests start reporting "no NavigationBar"
/// when the truth is "not yet" -- bump `_settle` in the same change.
///
/// Every page is kept to [widestPage] here, so that no screen has to do it.
/// [fillsScreen] is for a page that is drawn to the edges of any screen.
CustomTransitionPage _buildPageWithTransition({
  required BuildContext context,
  required GoRouterState state,
  required Widget child,
  bool fillsScreen = false,
}) {
  return CustomTransitionPage(
    key: state.pageKey,
    child: fillsScreen ? child : PageColumn(child: child),
    transitionsBuilder: (context, animation, secondaryAnimation, child) {
      return FadeTransition(opacity: animation, child: child);
    },
  );
}

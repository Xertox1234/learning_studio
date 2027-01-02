// The three tabs and the pages over them, through the app's own router and
// real taps. `find.text` alone would not show that a page can be reached.
import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter/rendering.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:go_router/go_router.dart';
import 'package:learning_studio_mobile/core/routing/app_router.dart';
import 'package:learning_studio_mobile/core/routing/main_shell.dart';
import 'package:learning_studio_mobile/core/theme/app_theme.dart';
import 'package:learning_studio_mobile/core/theme/studio_theme.dart';
import 'package:learning_studio_mobile/features/auth/login_screen.dart';
import 'package:learning_studio_mobile/features/auth/register_screen.dart';
import 'package:learning_studio_mobile/features/forum/forum_screen.dart';
import 'package:learning_studio_mobile/features/forum/screens/forum_thread_screen.dart';
import 'package:learning_studio_mobile/features/forum/services/forum_api.dart';
import 'package:learning_studio_mobile/features/forum/services/forum_sync_store.dart';
import 'package:learning_studio_mobile/features/inbox/inbox_screen.dart';
import 'package:learning_studio_mobile/features/practice/practice_screen.dart';
import 'package:learning_studio_mobile/features/profile/profile_screen.dart';
import 'package:learning_studio_mobile/services/auth_service.dart';
import 'package:learning_studio_mobile/services/user_profile_service.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

import '../features/forum/support/forum_test_support.dart';
import '../support/phones.dart';

const _screens = {
  'Practice': PracticeScreen,
  'Forum': ForumScreen,
  'Inbox': InboxScreen,
};

/// Past the 300 ms page fade. Two pumps: the router builds the new page on the
/// frame after the navigation.
Future<void> _settle(WidgetTester tester) async {
  await tester.pump();
  await tester.pump(const Duration(milliseconds: 400));
}

Future<GoRouter> _pumpShell(
  WidgetTester tester, {
  required bool loggedIn,
  FakeForumApi? forum,
  ThemeData? theme,
}) async {
  final container = ProviderContainer(
    overrides: [
      authServiceProvider.overrideWith(
        () => FakeAuthService(loggedIn: loggedIn),
      ),
      forumApiProvider.overrideWithValue(forum ?? FakeForumApi()),
      forumSyncStoreProvider.overrideWithValue(InMemoryForumSyncStore()),
      userProfileServiceProvider.overrideWith(
        () => FakeUserProfileService(username: 'tester'),
      ),
    ],
  );
  addTearDown(container.dispose);
  // The provider is autoDispose: hold it before reading.
  container.listen(appRouterProvider, (_, _) {});
  final router = container.read(appRouterProvider);
  await tester.pumpWidget(
    UncontrolledProviderScope(
      container: container,
      child: MaterialApp.router(theme: theme, routerConfig: router),
    ),
  );
  router.go(AppRoutes.practice);
  await _settle(tester);
  return router;
}

/// The page on top, a pushed one included. `currentConfiguration.uri` would
/// name only the page underneath.
String _path(GoRouter router) =>
    router.routerDelegate.currentConfiguration.last.matchedLocation;

Future<void> _tapTab(WidgetTester tester, String label) async {
  await tester.tap(
    find.descendant(of: find.byType(NavigationBar), matching: find.text(label)),
  );
  await _settle(tester);
}

void main() {
  // The Practice tab reads it.
  setUp(() => FlutterSecureStorage.setMockInitialValues({}));

  setUpAll(loadAppFonts);

  for (final loggedIn in [false, true]) {
    testWidgets('each tab opens its own screen, signed '
        '${loggedIn ? 'in' : 'out'}', (tester) async {
      final router = await _pumpShell(tester, loggedIn: loggedIn);
      for (final d in [
        ...MainShell.destinations.reversed,
        ...MainShell.destinations,
      ]) {
        await _tapTab(tester, d.label);
        expect(_path(router), d.route);
        expect(find.byType(_screens[d.label]!), findsOneWidget);
        expect(find.byType(NavigationBar), findsOneWidget);
      }
      expect(tester.takeException(), isNull);
      await tester.pump(const Duration(seconds: 4));
    });
  }

  testWidgets('the inbox is read again when its tab opens and when the app '
      'comes back', (tester) async {
    final forum = FakeForumApi();
    final router = await _pumpShell(tester, loggedIn: true, forum: forum);
    await _tapTab(tester, 'Inbox');
    expect(find.text('No messages yet.'), findsOneWidget);

    await _tapTab(tester, 'Forum');
    forum
      ..conversations = [conversation(otherUsername: 'bob')]
      ..unreadConversationCount = 1;
    await _tapTab(tester, 'Inbox');
    expect(find.text('bob'), findsOneWidget);
    expect(find.widgetWithText(Badge, '1'), findsOneWidget);

    Future<void> leaveAndReturn() async {
      for (final state in [
        AppLifecycleState.inactive,
        AppLifecycleState.hidden,
        AppLifecycleState.inactive,
        AppLifecycleState.resumed,
      ]) {
        tester.binding.handleAppLifecycleStateChanged(state);
      }
      await _settle(tester);
    }

    forum
      ..conversations = [conversation(otherUsername: 'carol')]
      ..unreadConversationCount = 2;
    await leaveAndReturn();
    expect(find.text('carol'), findsOneWidget);
    expect(find.widgetWithText(Badge, '2'), findsOneWidget);

    // A full list on top may be scrolled pages down: it is left alone.
    router.pushNamed('forumMessages');
    await _settle(tester);
    final reads = forum.fetchConversationsCalls.length;
    await leaveAndReturn();
    expect(forum.fetchConversationsCalls, hasLength(reads));
    await tester.pump(const Duration(seconds: 4));
  });

  for (final phone in testPhones) {
    testWidgets('the tabs fit and are accessible: ${phoneName(phone)}', (
      tester,
    ) async {
      usePhone(tester, phone, height: 640);
      await _pumpShell(
        tester,
        loggedIn: false,
        theme: AppTheme.build(Brightness.dark, AppDensity.cozy),
      );
      final tabs = find.byType(NavigationDestination);
      expect(tabs, findsNWidgets(3));
      for (final selected in MainShell.destinations) {
        await _tapTab(tester, selected.label);
        for (final (i, d) in MainShell.destinations.indexed) {
          final tab = tester.getRect(tabs.at(i));
          expect(tab.height, greaterThanOrEqualTo(48), reason: d.label);
          final words = tester
              .renderObjectList<RenderParagraph>(
                find.descendant(
                  of: tabs.at(i),
                  matching: find.byType(RichText),
                ),
              )
              .firstWhere((p) => p.text.toPlainText() == d.label);
          final box = words.localToGlobal(Offset.zero) & words.size;
          expect(tab.expandToInclude(box), tab, reason: d.label);
          expect(words.size.height, lessThan(22), reason: 'one line');
        }
        expect(tester.takeException(), isNull);
        await expectAccessible(tester);
      }
      await tester.pump(const Duration(seconds: 4));
    });
  }

  testWidgets('a topic covers the tabs, and Back returns to the forum', (
    tester,
  ) async {
    final router = await _pumpShell(
      tester,
      loggedIn: false,
      forum: FakeForumApi()..topicDetail = topicDetail(id: 42),
    );
    await _tapTab(tester, 'Forum');
    unawaited(router.push('/forum/topics/42'));
    await _settle(tester);
    expect(find.byType(ForumThreadScreen), findsOneWidget);
    expect(find.byType(NavigationBar), findsNothing);

    await tester.tap(find.byType(BackButton));
    await _settle(tester);
    expect(find.byType(ForumScreen), findsOneWidget);
    expect(find.byType(NavigationBar), findsOneWidget);
    await tester.pump(const Duration(seconds: 4));
  });

  testWidgets('a topic opened from the Inbox goes back to the Inbox', (
    tester,
  ) async {
    final router = await _pumpShell(
      tester,
      loggedIn: true,
      forum: FakeForumApi()
        ..topicDetail = topicDetail(id: 42)
        ..notifications = [notification(topicId: 42, topicTitle: 'Loops')],
    );
    await _tapTab(tester, 'Inbox');
    await tester.tap(find.textContaining('Loops'));
    await _settle(tester);
    expect(find.byType(ForumThreadScreen), findsOneWidget);

    router.pop();
    await _settle(tester);
    expect(find.byType(InboxScreen), findsOneWidget);
    expect(_path(router), AppRoutes.inbox);
    await tester.pump(const Duration(seconds: 4));
  });

  testWidgets('the Inbox tab shows how much is unread', (tester) async {
    await _pumpShell(
      tester,
      loggedIn: true,
      forum: FakeForumApi()
        ..unreadCount = 2
        ..unreadConversationCount = 1,
    );
    expect(
      find.descendant(of: find.byType(NavigationBar), matching: find.text('3')),
      findsOneWidget,
    );
    await tester.pump(const Duration(seconds: 4));
  });

  group('signed out, sign-in can be reached', () {
    testWidgets('from the profile, and register from it', (tester) async {
      final router = await _pumpShell(tester, loggedIn: false);
      await tester.tap(find.byTooltip('Profile'));
      await _settle(tester);
      expect(find.byType(ProfileScreen), findsOneWidget);

      await tester.tap(find.widgetWithText(FilledButton, 'Sign in'));
      await _settle(tester);
      expect(_path(router), AppRoutes.login);
      expect(find.byType(LoginScreen), findsOneWidget);

      await tester.tap(find.textContaining("Don't have an account"));
      await _settle(tester);
      expect(_path(router), AppRoutes.register);
      expect(find.byType(RegisterScreen), findsOneWidget);

      final back = find.textContaining('Already have an account');
      await tester.ensureVisible(back);
      await tester.pump();
      await tester.tap(back);
      await _settle(tester);
      expect(_path(router), AppRoutes.login);
      await tester.pump(const Duration(seconds: 4));
    });

    testWidgets('from the Inbox', (tester) async {
      final router = await _pumpShell(tester, loggedIn: false);
      await _tapTab(tester, 'Inbox');
      await tester.tap(
        find.widgetWithText(OutlinedButton, 'Create an account'),
      );
      await _settle(tester);
      expect(_path(router), AppRoutes.register);

      router.pop();
      await _settle(tester);
      await tester.tap(find.widgetWithText(FilledButton, 'Sign in'));
      await _settle(tester);
      await tester.enterText(
        find.widgetWithText(TextFormField, 'Email'),
        'ada@example.com',
      );
      await tester.enterText(
        find.widgetWithText(TextFormField, 'Password'),
        'secret1',
      );
      await tester.tap(find.widgetWithText(FilledButton, 'Sign in'));
      await _settle(tester);
      expect(_path(router), AppRoutes.inbox);
      expect(find.text('Notifications'), findsOneWidget);
      await tester.pump(const Duration(seconds: 4));
    });
  });

  testWidgets('Settings opens from the profile', (tester) async {
    final router = await _pumpShell(tester, loggedIn: false);
    await tester.tap(find.byTooltip('Profile'));
    await _settle(tester);
    await tester.tap(find.byIcon(LucideIcons.settings));
    await _settle(tester);
    expect(_path(router), AppRoutes.settings);
    await tester.pump(const Duration(seconds: 4));
  });
}
